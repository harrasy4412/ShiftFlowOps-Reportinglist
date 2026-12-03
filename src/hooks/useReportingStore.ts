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
import { computeLoadMatrix } from '../engine/matrix';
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
  RosterEntry,
  ShiftSelection,
  SystemSettings,
} from '../types/reporting';

const STORAGE_KEY = 'shiftflow_ops_workspace_v23';

interface PersistedWorkspace {
  master: MasterReport[];
  personnel: PersonnelPosition[];
  roster: RosterEntry[];
  history: HistoryEntry[];
  matrixSettings: MatrixSettings;
  settings: SystemSettings;
  manualDate: string;
  shiftSelection: ShiftSelection;
  lastRun: GeneratedRun | null;
}

function loadInitialState(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
      if (parsed && Array.isArray(parsed.master) && Array.isArray(parsed.personnel)) {
        return {
          master: parsed.master,
          personnel: parsed.personnel,
          roster: parsed.roster || SEED_ROSTER,
          history: parsed.history || buildSeedHistory(),
          matrixSettings: parsed.matrixSettings || DEFAULT_MATRIX_SETTINGS,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          manualDate: parsed.manualDate || '',
          shiftSelection: parsed.shiftSelection || 'Auto',
          lastRun: parsed.lastRun ?? null,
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
      setState((prev) => ({ ...prev, lastRun: run }));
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
        matrixSummary
      );
      setState((prev) => ({ ...prev, lastRun: nextRun }));
      const nManual = Object.values(nextRun.assignments).filter((a) => a.type === 'MANUAL').length;
      notify(
        'info',
        overrideReportId
          ? `PIC updated (MANUAL). Recalculated with ${nManual} manual override(s).`
          : `Recalculated. Manual overrides: ${nManual}.`
      );
    },
    [state.lastRun, state.settings, matrixSummary, notify]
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
    setState((prev) => ({ ...prev, lastRun: run }));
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
      matrixSummary
    );
    setState((prev) => ({ ...prev, lastRun: synced }));
    try {
      exportDistributionListToExcel(synced);
      notify('success', `Exported Distribution_List_${synced.shiftTitle}_${synced.shiftDate}.xlsx`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export Excel workbook.';
      notify('warning', msg);
    }
  }, [state.lastRun, state.settings, matrixSummary, notify]);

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
    });
    notify('success', 'Workspace reset to factory sample data.');
  }, [notify]);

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
          roster: parsed.roster || [],
          history: parsed.history || [],
          matrixSettings: parsed.matrixSettings || DEFAULT_MATRIX_SETTINGS,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          manualDate: parsed.manualDate || '',
          shiftSelection: parsed.shiftSelection || 'Auto',
          lastRun: parsed.lastRun ?? null,
        });
        notify('success', 'Workspace backup restored.');
      } catch {
        notify('warning', 'Failed to parse JSON backup file.');
      }
    },
    [notify]
  );

  return {
    state,
    matrixSummary,
    manualOverridesExist,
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
    updateMatrixSettings: (matrixSettings: MatrixSettings) =>
      setState((prev) => ({ ...prev, matrixSettings })),
    updateSettings: (settings: SystemSettings) => setState((prev) => ({ ...prev, settings })),
    runGeneration,
    recalculate,
    iterateAgain,
    clearToday,
    refreshRoster,
    exportExcel,
    resetAllSampleData,
    exportBackupJson,
    importBackupJson,
  };
}
