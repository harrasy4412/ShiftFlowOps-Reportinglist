import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_MATRIX_SETTINGS,
  DEFAULT_SETTINGS,
  SEED_MASTER_REPORTS,
  SEED_PERSONNEL,
  SEED_ROSTER,
  buildSeedHistory,
} from '../data/seedData';
import { exportDistributionListToExcel } from '../engine/excelExport';
import { computeLoadMatrix, normalizeMatrixSettings } from '../engine/matrix';
import {
  generateReportingList,
  recalculateWithOverrides,
  reoptimizeAssignments,
} from '../engine/scheduler';
import {
  GeneratedRun,
  HistoryEntry,
  MasterReport,
  MatrixSettings,
  PersonnelPosition,
  QueueWorkStatus,
  ReportQueueEntry,
  RosterEntry,
  ShiftSelection,
  SiteEmailConfig,
  SystemSettings,
  normalizeObservedTrends,
} from '../types/reporting';

const STORAGE_KEY = 'shiftflow_ops_workspace_v23';
export const CURRENT_MASTER_REVISION = 'rev_20261205_h2';

function getQueueShiftKey(shiftDate: string, isNight: boolean): string {
  return `${shiftDate}__${isNight ? 'Night' : 'Day'}`;
}

export interface PersistedWorkspace {
  master: MasterReport[];
  personnel: PersonnelPosition[];
  roster: RosterEntry[];
  history: HistoryEntry[];
  matrixSettings: MatrixSettings;
  settings: SystemSettings;
  manualDate: string;
  shiftSelection: ShiftSelection;
  lastRun: GeneratedRun | null;
  queueByShift?: Record<string, Record<string, ReportQueueEntry>>;
  runsByShift?: Record<string, GeneratedRun>;
  emailConfigs?: SiteEmailConfig[];
  masterRevision?: string;
}

function isIndonesianSite(site: string): boolean {
  const s = site.toLowerCase();
  return (
    s.includes('pama') ||
    s.includes('freeport') ||
    s.includes('ptfi') ||
    s.includes('indonesia') ||
    s.includes('kpp') ||
    s.includes('mifa') ||
    s.includes('sebuku') ||
    s.includes('kmr')
  );
}

function isChineseSite(site: string): boolean {
  const s = site.toLowerCase();
  return s.includes('hami') || s.includes('china') || s.includes('zijin');
}

function resolveDefaultSiteLanguage(site: string): SiteEmailConfig['language'] {
  if (isChineseSite(site)) return 'Chinese';
  if (isIndonesianSite(site)) return 'Indonesia';
  return 'English';
}

function upgradeUntouchedEmailDefaults(configs: SiteEmailConfig[]): SiteEmailConfig[] {
  return configs.map((c) => {
    if (isChineseSite(c.site) && c.language === 'English' && !c.to.trim() && !c.cc.trim()) {
      return { ...c, language: 'Chinese' };
    }
    return c;
  });
}

function buildDefaultEmailConfigs(master: MasterReport[]): SiteEmailConfig[] {
  const seen = new Set<string>();
  const configs: SiteEmailConfig[] = [];
  for (const r of master) {
    const site = r.site.trim();
    if (!site) continue;
    const key = site.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    configs.push({
      site,
      sensor: '',
      language: resolveDefaultSiteLanguage(site),
      to: '',
      cc: '',
    });
  }
  return configs.sort((a, b) => a.site.localeCompare(b.site));
}

function mergeEmailConfigsWithMaster(
  existing: SiteEmailConfig[] | undefined,
  master: MasterReport[]
): SiteEmailConfig[] {
  const base = Array.isArray(existing) && existing.length > 0
    ? upgradeUntouchedEmailDefaults(existing)
    : [];
  const seen = new Set(base.map((c) => c.site.trim().toLowerCase()));
  const merged = [...base];
  for (const r of master) {
    const site = r.site.trim();
    if (!site) continue;
    const key = site.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      site,
      sensor: '',
      language: resolveDefaultSiteLanguage(site),
      to: '',
      cc: '',
    });
  }
  return merged.sort((a, b) => a.site.localeCompare(b.site));
}

function withCachedRun(
  existing: Record<string, GeneratedRun> | undefined,
  run: GeneratedRun
): Record<string, GeneratedRun> {
  const key = getQueueShiftKey(run.shiftDate, run.isNight);
  const next = { ...(existing || {}), [key]: run };
  const keys = Object.keys(next);
  if (keys.length > 8) {
    for (const k of keys.slice(0, keys.length - 8)) {
      if (k !== key) delete next[k];
    }
  }
  return next;
}

function normalizeQueueByShift(
  rawQueue: Record<string, Record<string, ReportQueueEntry>> | undefined
): Record<string, Record<string, ReportQueueEntry>> {
  if (!rawQueue || typeof rawQueue !== 'object') return {};
  const normalized: Record<string, Record<string, ReportQueueEntry>> = {};
  for (const [shiftKey, shiftMap] of Object.entries(rawQueue)) {
    if (!shiftMap || typeof shiftMap !== 'object') continue;
    const cleanMap: Record<string, ReportQueueEntry> = {};
    for (const [reportId, entry] of Object.entries(shiftMap)) {
      if (!entry || typeof entry !== 'object') continue;
      cleanMap[reportId] = {
        reportId: entry.reportId || reportId,
        status: entry.status || 'Not Started',
        shiftOverride: entry.shiftOverride || '',
        startTime: entry.startTime || '',
        endTime: entry.endTime || '',
        done: Boolean(entry.done),
        observedTrend: normalizeObservedTrends(entry.observedTrend),
        unableReason: entry.unableReason || '',
        sentTime: entry.sentTime || '',
        updatedAt: entry.updatedAt,
      };
    }
    normalized[shiftKey] = cleanMap;
  }
  return normalized;
}

function normalizeSystemSettings(
  rawSettings: Partial<SystemSettings> & { EARLY_CUTOFF_1?: string; EARLY_CUTOFF_2?: string } | undefined,
  upgradeLegacyDefaults = false
): SystemSettings {
  const raw = rawSettings || {};
  const {
    EARLY_CUTOFF_1: legacyCutoff1,
    EARLY_CUTOFF_2: legacyCutoff2,
    ...rest
  } = raw;

  const merged: SystemSettings = {
    ...DEFAULT_SETTINGS,
    ...rest,
    DS_EARLY_CUTOFF_1:
      rest.DS_EARLY_CUTOFF_1 || legacyCutoff1 || DEFAULT_SETTINGS.DS_EARLY_CUTOFF_1,
    DS_EARLY_CUTOFF_2:
      rest.DS_EARLY_CUTOFF_2 || legacyCutoff2 || DEFAULT_SETTINGS.DS_EARLY_CUTOFF_2,
    NS_EARLY_CUTOFF_1: rest.NS_EARLY_CUTOFF_1 || DEFAULT_SETTINGS.NS_EARLY_CUTOFF_1,
    NS_EARLY_CUTOFF_2: rest.NS_EARLY_CUTOFF_2 || DEFAULT_SETTINGS.NS_EARLY_CUTOFF_2,
  };

  if (upgradeLegacyDefaults && raw.MINUTES_PER_LOAD === 60) {
    merged.MINUTES_PER_LOAD = DEFAULT_SETTINGS.MINUTES_PER_LOAD;
  }

  return merged;
}

function upgradeWorkspaceToCurrentMaster(
  parsed: Partial<PersistedWorkspace>
): PersistedWorkspace {
  const personnel = Array.isArray(parsed.personnel) && parsed.personnel.length > 0
    ? parsed.personnel
    : SEED_PERSONNEL;
  const roster = Array.isArray(parsed.roster) ? parsed.roster : SEED_ROSTER;
  const seededHistory = buildSeedHistory();
  const history = seededHistory.length > 0
    ? seededHistory
    : Array.isArray(parsed.history)
    ? parsed.history
    : [];
  const matrixSettings = normalizeMatrixSettings(parsed.matrixSettings);
  const settings = normalizeSystemSettings(
    parsed.settings as Partial<SystemSettings> & { EARLY_CUTOFF_1?: string; EARLY_CUTOFF_2?: string },
    true
  );
  const manualDate = parsed.manualDate || '';
  const shiftSelection = parsed.shiftSelection || 'Auto';
  const matrix = computeLoadMatrix(SEED_MASTER_REPORTS, history, matrixSettings, settings);
  const regeneratedRun = generateReportingList(
    manualDate,
    shiftSelection,
    SEED_MASTER_REPORTS,
    personnel,
    roster,
    matrix,
    settings
  );

  return {
    master: SEED_MASTER_REPORTS,
    personnel,
    roster,
    history,
    matrixSettings,
    settings,
    manualDate,
    shiftSelection,
    lastRun: regeneratedRun,
    queueByShift: normalizeQueueByShift(parsed.queueByShift),
    runsByShift: { [getQueueShiftKey(regeneratedRun.shiftDate, regeneratedRun.isNight)]: regeneratedRun },
    emailConfigs: mergeEmailConfigsWithMaster(parsed.emailConfigs, SEED_MASTER_REPORTS),
    masterRevision: CURRENT_MASTER_REVISION,
  };
}

function loadInitialState(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
      if (parsed && Array.isArray(parsed.master) && Array.isArray(parsed.personnel)) {
        if (parsed.masterRevision !== CURRENT_MASTER_REVISION) {
          return upgradeWorkspaceToCurrentMaster(parsed);
        }
        return {
          master: parsed.master,
          personnel: parsed.personnel,
          roster: Array.isArray(parsed.roster) ? parsed.roster : SEED_ROSTER,
          history: Array.isArray(parsed.history) ? parsed.history : buildSeedHistory(),
          matrixSettings: normalizeMatrixSettings(parsed.matrixSettings),
          settings: normalizeSystemSettings(
            parsed.settings as Partial<SystemSettings> & { EARLY_CUTOFF_1?: string; EARLY_CUTOFF_2?: string }
          ),
          manualDate: parsed.manualDate || '',
          shiftSelection: parsed.shiftSelection || 'Auto',
          lastRun: parsed.lastRun ?? null,
          queueByShift: normalizeQueueByShift(parsed.queueByShift),
          runsByShift: parsed.runsByShift && typeof parsed.runsByShift === 'object' ? parsed.runsByShift : {},
          emailConfigs:
            Array.isArray(parsed.emailConfigs) && parsed.emailConfigs.length > 0
              ? upgradeUntouchedEmailDefaults(parsed.emailConfigs)
              : buildDefaultEmailConfigs(parsed.master),
          masterRevision: CURRENT_MASTER_REVISION,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }

  const history = buildSeedHistory();
  const matrix = computeLoadMatrix(
    SEED_MASTER_REPORTS,
    history,
    DEFAULT_MATRIX_SETTINGS,
    DEFAULT_SETTINGS
  );
  const initialRun = generateReportingList(
    '',
    'Auto',
    SEED_MASTER_REPORTS,
    SEED_PERSONNEL,
    SEED_ROSTER,
    matrix,
    DEFAULT_SETTINGS
  );

  return {
    master: SEED_MASTER_REPORTS,
    personnel: SEED_PERSONNEL,
    roster: SEED_ROSTER,
    history,
    matrixSettings: DEFAULT_MATRIX_SETTINGS,
    settings: DEFAULT_SETTINGS,
    manualDate: '',
    shiftSelection: 'Auto',
    lastRun: initialRun,
    queueByShift: {},
    runsByShift: { [getQueueShiftKey(initialRun.shiftDate, initialRun.isNight)]: initialRun },
    emailConfigs: buildDefaultEmailConfigs(SEED_MASTER_REPORTS),
    masterRevision: CURRENT_MASTER_REVISION,
  };
}

export interface ToastNotice {
  id: number;
  tone: 'info' | 'success' | 'warning';
  message: string;
}

export function useReportingStore() {
  const [state, setState] = useState<PersistedWorkspace>(() => loadInitialState());
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const notify = useCallback((tone: ToastNotice['tone'], message: string) => {
    setToast({ id: Date.now(), tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const matrixSummary = useMemo(
    () =>
      computeLoadMatrix(
        state.master,
        state.history,
        state.matrixSettings,
        state.settings
      ),
    [state.master, state.history, state.matrixSettings, state.settings]
  );

  const manualOverridesExist = useMemo(() => {
    if (!state.lastRun) return false;
    return Object.values(state.lastRun.assignments).some((a) => a.type === 'MANUAL');
  }, [state.lastRun]);

  const runGeneration = useCallback(
    (overrideNotice?: string) => {
      const run = generateReportingList(
        state.manualDate,
        state.shiftSelection,
        state.master,
        state.personnel,
        state.roster,
        matrixSummary,
        state.settings
      );
      setState((prev) => ({
        ...prev,
        lastRun: run,
        runsByShift: withCachedRun(prev.runsByShift, run),
      }));
      const crit = run.warnings.filter((w) => w.severity === 'CRITICAL').length;
      const warn = run.warnings.filter((w) => w.severity === 'WARNING').length;
      notify(
        crit > 0 ? 'warning' : 'success',
        overrideNotice ||
          `${run.shiftTitle} generated: ${run.totalReports} reports, ${run.personnel.length} positions (${crit} critical, ${warn} warnings).`
      );
      return run;
    },
    [state.manualDate, state.shiftSelection, state.master, state.personnel, state.roster, matrixSummary, state.settings, notify]
  );

  const recalculate = useCallback(
    (overrideReportId: string | null = null, newPersonCode: string | null = null) => {
      if (!state.lastRun) {
        notify('warning', 'Nothing to recalculate. Generate a reporting list first.');
        return;
      }
      const nextRun = recalculateWithOverrides(
        state.lastRun,
        overrideReportId,
        newPersonCode,
        state.settings,
        matrixSummary,
        state.master,
        state.personnel
      );
      setState((prev) => ({
        ...prev,
        lastRun: nextRun,
        runsByShift: withCachedRun(prev.runsByShift, nextRun),
      }));
      const nManual = Object.values(nextRun.assignments).filter((a) => a.type === 'MANUAL').length;
      notify(
        'info',
        overrideReportId
          ? `PIC updated (MANUAL). Recalculated with ${nManual} manual override(s).`
          : `Recalculated. Manual overrides: ${nManual}.`
      );
    },
    [state.lastRun, state.settings, matrixSummary, state.master, state.personnel, notify]
  );

  const iterateAgain = useCallback(() => {
    if (!state.lastRun) {
      notify('warning', 'Nothing to optimize. Generate a reporting list first.');
      return;
    }
    if (state.lastRun.personnel.length < 2 || state.lastRun.reports.length < 1) {
      notify('warning', 'At least 2 positions on duty and 1 report are needed to iterate.');
      return;
    }
    const { run, improved, oldCost, newCost } = reoptimizeAssignments(
      state.lastRun,
      state.settings,
      matrixSummary
    );
    setState((prev) => ({
      ...prev,
      lastRun: run,
      runsByShift: withCachedRun(prev.runsByShift, run),
    }));
    if (improved) {
      notify(
        'success',
        `Better assignment found: cost ${Math.round(oldCost).toLocaleString()} -> ${Math.round(newCost).toLocaleString()}.`
      );
    } else {
      notify(
        'info',
        `No lower cost found; kept current assignment (cost ${Math.round(oldCost).toLocaleString()}).`
      );
    }
  }, [state.lastRun, state.settings, matrixSummary, notify]);

  const clearToday = useCallback(() => {
    setState((prev) => ({ ...prev, lastRun: null }));
    notify('info', 'Cleared current pool, assignment, final list, and dashboard.');
  }, [notify]);

  const refreshRoster = useCallback(() => {
    let added = 0;
    setState((prev) => {
      const existing = new Set(prev.roster.map((r) => r.code.toUpperCase()));
      const additions: RosterEntry[] = [];
      for (const pos of prev.personnel) {
        if (pos.code.trim() && !existing.has(pos.code.trim().toUpperCase())) {
          existing.add(pos.code.trim().toUpperCase());
          additions.push({ code: pos.code.trim(), dayName: '', nightName: '' });
          added += 1;
        }
      }
      if (additions.length === 0) return prev;
      return { ...prev, roster: [...prev.roster, ...additions] };
    });
    notify('info', `${added} position(s) added to the roster.`);
  }, [notify]);

  const exportExcel = useCallback(() => {
    if (!state.lastRun || state.lastRun.totalReports === 0) {
      notify('warning', 'Nothing to export. Generate a reporting list first.');
      return;
    }
    const synced = recalculateWithOverrides(
      state.lastRun,
      null,
      null,
      state.settings,
      matrixSummary,
      state.master,
      state.personnel
    );
    setState((prev) => ({ ...prev, lastRun: synced }));
    try {
      exportDistributionListToExcel(synced);
      notify('success', `Exported Distribution_List_${synced.shiftTitle}_${synced.shiftDate}.xlsx`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export Excel workbook.';
      notify('warning', msg);
    }
  }, [state.lastRun, state.settings, matrixSummary, state.master, state.personnel, notify]);

  const resetAllSampleData = useCallback(() => {
    const history = buildSeedHistory();
    const matrix = computeLoadMatrix(
      SEED_MASTER_REPORTS,
      history,
      DEFAULT_MATRIX_SETTINGS,
      DEFAULT_SETTINGS
    );
    const initialRun = generateReportingList(
      '',
      'Auto',
      SEED_MASTER_REPORTS,
      SEED_PERSONNEL,
      SEED_ROSTER,
      matrix,
      DEFAULT_SETTINGS
    );
    setState({
      master: SEED_MASTER_REPORTS,
      personnel: SEED_PERSONNEL,
      roster: SEED_ROSTER,
      history,
      matrixSettings: DEFAULT_MATRIX_SETTINGS,
      settings: DEFAULT_SETTINGS,
      manualDate: '',
      shiftSelection: 'Auto',
      lastRun: initialRun,
      queueByShift: {},
      runsByShift: { [getQueueShiftKey(initialRun.shiftDate, initialRun.isNight)]: initialRun },
      emailConfigs: buildDefaultEmailConfigs(SEED_MASTER_REPORTS),
      masterRevision: CURRENT_MASTER_REVISION,
    });
    notify('success', 'Workspace reset to factory sample data.');
  }, [notify]);

  const currentQueue = useMemo<Record<string, ReportQueueEntry>>(() => {
    if (!state.lastRun) return {};
    const key = getQueueShiftKey(state.lastRun.shiftDate, state.lastRun.isNight);
    return state.queueByShift?.[key] || {};
  }, [state.lastRun, state.queueByShift]);

  const selectQueueShift = useCallback(
    (targetDate: string, targetShift: 'Day' | 'Night', forceRegenerate = false) => {
      const cleanDate = targetDate || state.lastRun?.shiftDate || new Date().toISOString().slice(0, 10);
      const isNight = targetShift === 'Night';
      const key = getQueueShiftKey(cleanDate, isNight);
      const cached = !forceRegenerate ? state.runsByShift?.[key] : undefined;

      if (cached) {
        setState((prev) => ({
          ...prev,
          manualDate: cleanDate,
          shiftSelection: targetShift,
          lastRun: cached,
        }));
        notify(
          'info',
          `Loaded ${cached.shiftTitle} report queue for ${cleanDate} (${cached.totalReports} reports).`
        );
        return;
      }

      const generated = generateReportingList(
        cleanDate,
        targetShift,
        state.master,
        state.personnel,
        state.roster,
        matrixSummary,
        state.settings
      );
      setState((prev) => ({
        ...prev,
        manualDate: cleanDate,
        shiftSelection: targetShift,
        lastRun: generated,
        runsByShift: withCachedRun(prev.runsByShift, generated),
      }));
      notify(
        'success',
        `${generated.shiftTitle} report queue set for ${cleanDate} (${generated.totalReports} reports).`
      );
    },
    [
      state.lastRun,
      state.runsByShift,
      state.master,
      state.personnel,
      state.roster,
      matrixSummary,
      state.settings,
      notify,
    ]
  );

  const updateQueueEntry = useCallback(
    (reportId: string, patch: Partial<ReportQueueEntry>) => {
      if (!state.lastRun) return;
      const shiftKey = getQueueShiftKey(state.lastRun.shiftDate, state.lastRun.isNight);
      setState((prev) => {
        const allQueues = prev.queueByShift || {};
        const shiftQueue = allQueues[shiftKey] || {};
        const existing: ReportQueueEntry = shiftQueue[reportId] || {
          reportId,
          status: 'Not Started',
          shiftOverride: '',
          startTime: '',
          endTime: '',
          done: false,
          observedTrend: [],
          unableReason: '',
          sentTime: '',
        };
        const normalizedExistingTrends = normalizeObservedTrends(existing.observedTrend);
        const normalizedPatchTrends =
          patch.observedTrend !== undefined
            ? normalizeObservedTrends(patch.observedTrend)
            : normalizedExistingTrends;

        const merged: ReportQueueEntry = {
          ...existing,
          ...patch,
          reportId,
          observedTrend: normalizedPatchTrends,
          updatedAt: new Date().toISOString(),
        };

        if (
          patch.observedTrend !== undefined &&
          normalizedPatchTrends.length > 0 &&
          patch.status === undefined
        ) {
          merged.status = 'Done';
          merged.done = true;
          merged.unableReason = '';
        } else if (
          patch.unableReason !== undefined &&
          patch.unableReason !== '' &&
          patch.status === undefined
        ) {
          merged.status = 'Unable';
          merged.done = false;
          merged.observedTrend = [];
        } else if (patch.done !== undefined && patch.status === undefined) {
          if (patch.done) {
            merged.status = 'Done';
            merged.unableReason = '';
          } else {
            merged.status = merged.startTime.trim() ? 'In Progress' : 'Not Started';
            merged.observedTrend = [];
          }
        } else if (patch.status !== undefined) {
          const st: QueueWorkStatus = patch.status;
          merged.done = st === 'Done';
          if (st === 'Done') {
            merged.unableReason = '';
          } else if (st === 'Unable') {
            merged.observedTrend = [];
          } else {
            merged.observedTrend = [];
            merged.unableReason = '';
          }
        } else if (
          patch.startTime !== undefined &&
          patch.startTime.trim() &&
          existing.status === 'Not Started' &&
          !merged.done &&
          merged.status !== 'Unable'
        ) {
          merged.status = 'In Progress';
        }

        return {
          ...prev,
          queueByShift: {
            ...allQueues,
            [shiftKey]: {
              ...shiftQueue,
              [reportId]: merged,
            },
          },
        };
      });
    },
    [state.lastRun]
  );

  const resetCurrentQueue = useCallback(() => {
    if (!state.lastRun) return;
    const shiftKey = getQueueShiftKey(state.lastRun.shiftDate, state.lastRun.isNight);
    setState((prev) => {
      const nextQueues = { ...(prev.queueByShift || {}) };
      delete nextQueues[shiftKey];
      return { ...prev, queueByShift: nextQueues };
    });
    notify('info', `Reset Report Progress timestamps and statuses for ${state.lastRun.shiftTitle}.`);
  }, [state.lastRun, notify]);

  const syncQueueToHistory = useCallback(() => {
    if (!state.lastRun) {
      notify('warning', 'Generate a reporting list before syncing queue logs.');
      return;
    }
    const run = state.lastRun;
    const defaultShiftLabel: 'Day' | 'Night' = run.isNight ? 'Night' : 'Day';
    const shiftKey = getQueueShiftKey(run.shiftDate, run.isNight);
    const shiftQueue = state.queueByShift?.[shiftKey] || {};

    const finishedReports = run.reports.filter((rep) => {
      const q = shiftQueue[rep.id];
      return q && (q.done || q.status === 'Done' || q.status === 'Unable');
    });

    if (finishedReports.length === 0) {
      notify('warning', 'No Done or Unable reports in the current queue to sync.');
      return;
    }

    const trendToScore = (trends: ReportQueueEntry['observedTrend']): 1 | 2 | 3 | 4 => {
      let maxScore: 1 | 2 | 3 | 4 = 1;
      for (const trend of normalizeObservedTrends(trends)) {
        if (trend === 'Failure Pattern' || trend === 'Slip Pattern') {
          return 4;
        }
        if (
          trend === 'Progressive' ||
          trend === 'Rapid Movement' ||
          trend === 'Material Detachment'
        ) {
          maxScore = Math.max(maxScore, 3) as 1 | 2 | 3 | 4;
        } else if (trend === 'Linear' || trend === 'Regressive') {
          maxScore = Math.max(maxScore, 2) as 1 | 2 | 3 | 4;
        }
      }
      return maxScore;
    };

    let addedCount = 0;
    let updatedCount = 0;

    setState((prev) => {
      const nextHistory = [...prev.history];
      for (const rep of finishedReports) {
        const q = shiftQueue[rep.id];
        const asg = run.assignments[rep.id];
        const effectiveShift: 'Day' | 'Night' = q.shiftOverride || defaultShiftLabel;
        const isUnable = q.status === 'Unable';
        const uid = `Q-${run.shiftDate}-${effectiveShift}-${rep.id}`;
        const existingIdx = nextHistory.findIndex((h) => h.uid === uid);
        const trends = normalizeObservedTrends(q.observedTrend);
        const detailRemark = isUnable
          ? `Unable (${q.unableReason || 'Unspecified'})`
          : trends.length > 0
          ? `${trends.join(', ')}${rep.reportName ? ` · ${rep.reportName}` : ''}`
          : rep.reportName || rep.remark || '';

        const entry: HistoryEntry = {
          uid,
          date: run.shiftDate,
          shift: effectiveShift,
          position: asg?.personCode || '-',
          site: rep.site,
          sensor: rep.radar,
          start: q.startTime || '',
          finished: q.endTime || '',
          timeOverrideMin: null,
          emailSent: q.sentTime || '',
          reportType: rep.frequency,
          status: isUnable ? 'Unable' : 'Done',
          eventTrend: isUnable ? 1 : trendToScore(trends),
          connection: q.unableReason === 'Link Down' || q.unableReason === 'Lost connection' ? 'Poor' : 'Good',
          difficulty: isUnable ? 2 : 1,
          remark: detailRemark,
        };
        if (existingIdx >= 0) {
          nextHistory[existingIdx] = { ...nextHistory[existingIdx], ...entry };
          updatedCount += 1;
        } else {
          nextHistory.unshift(entry);
          addedCount += 1;
        }
      }
      return { ...prev, history: nextHistory };
    });

    notify(
      'success',
      `Synced Done/Unable queue items to History Log (${addedCount} added, ${updatedCount} updated).`
    );
  }, [state.lastRun, state.queueByShift, notify]);

  const exportBackupJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shiftflow_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Workspace JSON backup downloaded.');
  }, [state, notify]);

  const importBackupJson = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<PersistedWorkspace>;
        if (!Array.isArray(parsed.master) || !Array.isArray(parsed.personnel)) {
          notify('warning', 'Invalid backup JSON structure.');
          return;
        }
        setState({
          master: parsed.master,
          personnel: parsed.personnel,
          roster: Array.isArray(parsed.roster) ? parsed.roster : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
          matrixSettings: normalizeMatrixSettings(parsed.matrixSettings),
          settings: normalizeSystemSettings(
            parsed.settings as Partial<SystemSettings> & { EARLY_CUTOFF_1?: string; EARLY_CUTOFF_2?: string }
          ),
          manualDate: parsed.manualDate || '',
          shiftSelection: parsed.shiftSelection || 'Auto',
          lastRun: parsed.lastRun ?? null,
          queueByShift: normalizeQueueByShift(parsed.queueByShift),
          runsByShift: parsed.runsByShift && typeof parsed.runsByShift === 'object' ? parsed.runsByShift : {},
          emailConfigs:
            Array.isArray(parsed.emailConfigs) && parsed.emailConfigs.length > 0
              ? upgradeUntouchedEmailDefaults(parsed.emailConfigs)
              : buildDefaultEmailConfigs(parsed.master),
          masterRevision: parsed.masterRevision || CURRENT_MASTER_REVISION,
        });
        notify('success', 'Workspace backup restored.');
      } catch {
        notify('warning', 'Failed to parse JSON backup file.');
      }
    },
    [notify]
  );

  const replaceWorkspaceFromCloud = useCallback(
    (payload: Partial<PersistedWorkspace>): boolean => {
      if (!payload || !Array.isArray(payload.master) || !Array.isArray(payload.personnel)) {
        return false;
      }
      if (payload.masterRevision !== CURRENT_MASTER_REVISION) {
        setState(upgradeWorkspaceToCurrentMaster(payload));
        return true;
      }
      setState({
        master: payload.master,
        personnel: payload.personnel,
        roster: Array.isArray(payload.roster) ? payload.roster : [],
        history: Array.isArray(payload.history) ? payload.history : [],
        matrixSettings: normalizeMatrixSettings(payload.matrixSettings),
        settings: normalizeSystemSettings(
          payload.settings as Partial<SystemSettings> & { EARLY_CUTOFF_1?: string; EARLY_CUTOFF_2?: string }
        ),
        manualDate: payload.manualDate || '',
        shiftSelection: payload.shiftSelection || 'Auto',
        lastRun: payload.lastRun ?? null,
        queueByShift: normalizeQueueByShift(payload.queueByShift),
        runsByShift: payload.runsByShift && typeof payload.runsByShift === 'object' ? payload.runsByShift : {},
        emailConfigs:
          Array.isArray(payload.emailConfigs) && payload.emailConfigs.length > 0
            ? upgradeUntouchedEmailDefaults(payload.emailConfigs)
            : buildDefaultEmailConfigs(payload.master),
        masterRevision: CURRENT_MASTER_REVISION,
      });
      return true;
    },
    []
  );

  const updateMatrixSettings = useCallback((rawMatrixSettings: MatrixSettings) => {
    const matrixSettings = normalizeMatrixSettings(rawMatrixSettings);
    setState((prev) => {
      if (!prev.lastRun) return { ...prev, matrixSettings };
      const nextMatrix = computeLoadMatrix(
        prev.master,
        prev.history,
        matrixSettings,
        prev.settings
      );
      const nextRun = recalculateWithOverrides(
        prev.lastRun,
        null,
        null,
        prev.settings,
        nextMatrix,
        prev.master,
        prev.personnel
      );
      return {
        ...prev,
        matrixSettings,
        lastRun: nextRun,
        runsByShift: withCachedRun(prev.runsByShift, nextRun),
      };
    });
  }, []);

  const updateSettings = useCallback((settings: SystemSettings) => {
    setState((prev) => {
      if (!prev.lastRun) return { ...prev, settings };
      const nextMatrix = computeLoadMatrix(
        prev.master,
        prev.history,
        prev.matrixSettings,
        settings
      );
      const nextRun = recalculateWithOverrides(
        prev.lastRun,
        null,
        null,
        settings,
        nextMatrix,
        prev.master,
        prev.personnel
      );
      return {
        ...prev,
        settings,
        lastRun: nextRun,
        runsByShift: withCachedRun(prev.runsByShift, nextRun),
      };
    });
  }, []);

  return {
    state,
    matrixSummary,
    manualOverridesExist,
    currentQueue,
    emailConfigs: state.emailConfigs || [],
    toast,
    notify,
    dismissToast: () => setToast(null),
    setManualDate: (manualDate: string) => setState((prev) => ({ ...prev, manualDate })),
    setShiftSelection: (shiftSelection: ShiftSelection) =>
      setState((prev) => ({ ...prev, shiftSelection })),
    updateRoster: (roster: RosterEntry[]) => setState((prev) => ({ ...prev, roster })),
    updateMaster: (master: MasterReport[]) => setState((prev) => ({ ...prev, master })),
    updatePersonnel: (personnel: PersonnelPosition[]) =>
      setState((prev) => ({ ...prev, personnel })),
    updateHistory: (history: HistoryEntry[]) => setState((prev) => ({ ...prev, history })),
    updateMatrixSettings,
    updateSettings,
    updateEmailConfigs: (emailConfigs: SiteEmailConfig[]) =>
      setState((prev) => ({ ...prev, emailConfigs })),
    updateQueueEntry,
    selectQueueShift,
    resetCurrentQueue,
    syncQueueToHistory,
    runGeneration,
    recalculate,
    iterateAgain,
    clearToday,
    refreshRoster,
    exportExcel,
    resetAllSampleData,
    exportBackupJson,
    importBackupJson,
    replaceWorkspaceFromCloud,
  };
}
