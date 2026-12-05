import { DEFAULT_MATRIX_SETTINGS } from '../data/seedData';
import {
  HistoryEntry,
  MasterReport,
  MatrixRow,
  MatrixSettings,
  MatrixSummary,
  RadarCategory,
  RemarkCategory,
  SystemSettings,
} from '../types/reporting';
import { addDaysISO, durationMinutes, formatDateISO } from './timeUtils';

function toFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Safely normalizes persisted MatrixSettings (including older 6-factor payloads
 * from localStorage or Supabase) into the 3-factor schema.
 */
export function normalizeMatrixSettings(raw: unknown): MatrixSettings {
  const def = DEFAULT_MATRIX_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return {
      ...def,
      weights: { ...def.weights },
      maps: {
        radar: { ...def.maps.radar },
        remark: { ...def.maps.remark },
      },
    };
  }

  const r = raw as Record<string, unknown>;
  const rawWeights = (r.weights && typeof r.weights === 'object' ? r.weights : {}) as Record<
    string,
    unknown
  >;
  const rawMaps = (r.maps && typeof r.maps === 'object' ? r.maps : {}) as Record<string, unknown>;
  const rawRadarMap = (
    rawMaps.radar && typeof rawMaps.radar === 'object' ? rawMaps.radar : {}
  ) as Record<string, unknown>;
  const rawRemarkMap = (
    rawMaps.remark && typeof rawMaps.remark === 'object' ? rawMaps.remark : {}
  ) as Record<string, unknown>;

  const hasNewWeights =
    typeof rawWeights.radar === 'number' && typeof rawWeights.remark === 'number';

  return {
    windowDays: Math.max(1, Math.round(toFiniteNumber(r.windowDays, def.windowDays))),
    windowEnd: typeof r.windowEnd === 'string' ? r.windowEnd : def.windowEnd,
    weekWeight: Math.min(1, Math.max(0, toFiniteNumber(r.weekWeight, def.weekWeight))),
    minRecords: Math.max(1, Math.round(toFiniteNumber(r.minRecords, def.minRecords))),
    loadFloor: Math.min(1, Math.max(0, toFiniteNumber(r.loadFloor, def.loadFloor))),
    hardPercentile: Math.min(
      1,
      Math.max(0, toFiniteNumber(r.hardPercentile, def.hardPercentile))
    ),
    weights: hasNewWeights
      ? {
          radar: Math.max(0, toFiniteNumber(rawWeights.radar, def.weights.radar)),
          time: Math.max(0, toFiniteNumber(rawWeights.time, def.weights.time)),
          remark: Math.max(0, toFiniteNumber(rawWeights.remark, def.weights.remark)),
        }
      : { ...def.weights },
    maps: {
      radar: {
        FX: toFiniteNumber(rawRadarMap.FX, def.maps.radar.FX),
        Omni: toFiniteNumber(rawRadarMap.Omni, def.maps.radar.Omni),
        SARX: toFiniteNumber(rawRadarMap.SARX, def.maps.radar.SARX),
        XT: toFiniteNumber(rawRadarMap.XT, def.maps.radar.XT),
      },
      remark: {
        DQP: toFiniteNumber(rawRemarkMap.DQP, def.maps.remark.DQP),
        'No DQP Check': toFiniteNumber(
          rawRemarkMap['No DQP Check'],
          def.maps.remark['No DQP Check']
        ),
      },
    },
  };
}

function percentRankInc(sortedAsc: number[], x: number): number {
  const n = sortedAsc.length;
  if (n <= 1) return 0.5;
  if (x <= sortedAsc[0]) return 0;
  if (x >= sortedAsc[n - 1]) return 1;

  for (let i = 0; i < n; i += 1) {
    if (Math.abs(sortedAsc[i] - x) < 1e-12) {
      return i / (n - 1);
    }
    if (i < n - 1 && sortedAsc[i] < x && x < sortedAsc[i + 1]) {
      const frac = (x - sortedAsc[i]) / (sortedAsc[i + 1] - sortedAsc[i]);
      return (i + frac) / (n - 1);
    }
  }
  return 0.5;
}

export function getEffectiveHistoryMinutes(h: HistoryEntry): number | null {
  if (h.timeOverrideMin !== null && !Number.isNaN(h.timeOverrideMin)) {
    return h.timeOverrideMin;
  }
  return durationMinutes(h.start, h.finished);
}

function normKeyPart(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function classifyRadarType(radarOrSensor: string): RadarCategory {
  const s = radarOrSensor.trim().toUpperCase();
  if (!s) return 'XT';
  if (s.includes('SARX')) return 'SARX';
  if (s.includes('OMNI')) return 'Omni';
  if (s.endsWith('FX') || /\bFX\b/.test(s)) return 'FX';
  if (s.endsWith('XT') || /\bXT\b/.test(s)) return 'XT';
  return 'XT';
}

export function classifyRemarkType(fields: {
  additionalNote?: string;
  remark?: string;
  reportName?: string;
}): RemarkCategory {
  const combined = `${fields.additionalNote || ''} ${fields.remark || ''} ${
    fields.reportName || ''
  }`.toLowerCase();
  if (
    combined.includes('no dqp') ||
    combined.includes('no-dqp') ||
    combined.includes('without dqp') ||
    combined.includes('tanpa dqp')
  ) {
    return 'No DQP Check';
  }
  return 'DQP';
}

export function computeHistoryRowScores(h: HistoryEntry, rawMatrixCfg: MatrixSettings) {
  const matrixCfg = normalizeMatrixSettings(rawMatrixCfg);
  const timeMin = getEffectiveHistoryMinutes(h);
  const radarCategory = classifyRadarType(h.sensor);
  const radarScore = matrixCfg.maps.radar[radarCategory] ?? matrixCfg.maps.radar.XT;
  const remarkCategory = classifyRemarkType({ remark: h.remark });
  const remarkScore = matrixCfg.maps.remark[remarkCategory] ?? matrixCfg.maps.remark.DQP;
  return { timeMin, radarCategory, radarScore, remarkCategory, remarkScore };
}

export function computeLoadMatrix(
  master: MasterReport[],
  history: HistoryEntry[],
  rawMatrixCfg: MatrixSettings,
  settings: SystemSettings
): MatrixSummary {
  const matrixCfg = normalizeMatrixSettings(rawMatrixCfg);
  const isManualMode = settings.LOAD_MODE === 'Manual';

  // Window end calculation: explicit windowEnd or max(history.date) or today
  let maxHistDate = '';
  for (const h of history) {
    if (h.date && h.date > maxHistDate) maxHistDate = h.date;
  }
  const windowEndCalc = matrixCfg.windowEnd.trim()
    ? matrixCfg.windowEnd.trim()
    : maxHistDate || formatDateISO(new Date());
  const windowStart = addDaysISO(windowEndCalc, -(Math.max(1, matrixCfg.windowDays) - 1));

  // Precompute history durations & group by site|sensor|type
  type HistDurationItem = {
    date: string;
    inWeek: boolean;
    timeMin: number | null;
  };

  const grouped = new Map<string, HistDurationItem[]>();
  for (const h of history) {
    const key = `${normKeyPart(h.site)}||${normKeyPart(h.sensor)}||${normKeyPart(h.reportType)}`;
    const timeMin = getEffectiveHistoryMinutes(h);
    const inWeek = h.date >= windowStart && h.date <= windowEndCalc;
    const item: HistDurationItem = { date: h.date, inWeek, timeMin };
    const list = grouped.get(key);
    if (list) list.push(item);
    else grouped.set(key, [item]);
  }

  const avg = (nums: number[]): number | null => {
    if (nums.length === 0) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  };

  const ww = Math.min(1, Math.max(0, matrixCfg.weekWeight));

  interface IntermediateRow {
    no: number;
    report: MasterReport;
    radarCategory: RadarCategory;
    remarkCategory: RemarkCategory;
    radarScore: number;
    remarkScore: number;
    nAll: number;
    nWeek: number;
    timeWeek: number | null;
    timeAll: number | null;
    timeBlend: number | null;
    timeVsBase: number | null;
  }

  const inter: IntermediateRow[] = master.map((r, idx) => {
    const key = `${normKeyPart(r.site)}||${normKeyPart(r.radar)}||${normKeyPart(r.frequency)}`;
    const items = grouped.get(key) || [];
    const nAll = items.length;
    const weekItems = items.filter((x) => x.inWeek);
    const nWeek = weekItems.length;

    const timeAllList = items.map((x) => x.timeMin).filter((v): v is number => v !== null);
    const timeWeekList = weekItems.map((x) => x.timeMin).filter((v): v is number => v !== null);
    const timeAll = avg(timeAllList);
    const timeWeek = nWeek > 0 ? avg(timeWeekList) : null;
    const timeBlend =
      timeAll === null ? null : timeWeek === null ? timeAll : ww * timeWeek + (1 - ww) * timeAll;
    const timeVsBase =
      timeWeek !== null && timeAll !== null && timeAll !== 0 ? timeWeek / timeAll - 1 : null;

    const radarCategory = classifyRadarType(r.radar);
    const remarkCategory = classifyRemarkType({
      additionalNote: r.additionalNote,
      remark: r.remark,
      reportName: r.reportName,
    });
    const radarScore = matrixCfg.maps.radar[radarCategory] ?? matrixCfg.maps.radar.XT;
    const remarkScore = matrixCfg.maps.remark[remarkCategory] ?? matrixCfg.maps.remark.DQP;

    return {
      no: idx + 1,
      report: r,
      radarCategory,
      remarkCategory,
      radarScore,
      remarkScore,
      nAll,
      nWeek,
      timeWeek,
      timeAll,
      timeBlend,
      timeVsBase,
    };
  });

  const sortedTimeBlends = inter
    .map((x) => x.timeBlend)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  const wR = matrixCfg.weights.radar;
  const wT = matrixCfg.weights.time;
  const wM = matrixCfg.weights.remark;
  const wSum = wR + wT + wM;

  const withScores = inter.map((x) => {
    const timeScore =
      x.timeBlend === null ? null : percentRankInc(sortedTimeBlends, x.timeBlend);
    let rawScore: number | null = null;
    if (x.nAll > 0 && wSum > 0 && (timeScore !== null || wT === 0)) {
      rawScore =
        (wR * x.radarScore + wT * (timeScore ?? 0) + wM * x.remarkScore) / wSum;
    }
    return { ...x, timeScore, rawScore };
  });

  const sortedRawScores = withScores
    .map((x) => x.rawScore)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  const loadFloor = matrixCfg.loadFloor;
  const minRecs = matrixCfg.minRecords;
  const hardPct = matrixCfg.hardPercentile;

  const preApplied = withScores.map((x) => {
    const loadPct = x.rawScore === null ? null : percentRankInc(sortedRawScores, x.rawScore);
    const histLoad =
      loadPct === null ? null : Math.round((loadFloor + (1 - loadFloor) * loadPct) * 100) / 100;
    const eligible = histLoad !== null && x.nAll >= minRecs;
    const pairNew =
      eligible && x.report.active && x.report.load > 0 && histLoad !== null ? histLoad : 0;
    const pairOld = eligible && x.report.active && x.report.load > 0 ? x.report.load : 0;
    return { ...x, loadPct, histLoad, eligible, pairNew, pairOld };
  });

  const sumPairNew = preApplied.reduce((s, r) => s + r.pairNew, 0);
  const sumPairOld = preApplied.reduce((s, r) => s + r.pairOld, 0);
  const loadScaleRaw = sumPairOld > 0 ? sumPairNew / sumPairOld : 1;
  const loadScaleApplied = isManualMode ? 1 : loadScaleRaw;

  const pctDesc = preApplied
    .map((x) => x.loadPct)
    .filter((v): v is number => v !== null)
    .sort((a, b) => b - a);

  const rows: MatrixRow[] = preApplied.map((x) => {
    const appliedLoad = isManualMode
      ? x.report.load
      : x.eligible && x.histLoad !== null
      ? x.histLoad
      : x.report.load * loadScaleApplied;

    const hardFlag = x.eligible && x.loadPct !== null && x.loadPct >= hardPct;
    const hardScore = x.eligible ? x.rawScore : null;
    const source: MatrixRow['source'] = isManualMode
      ? 'Manual'
      : x.eligible
      ? 'History'
      : 'Manual x scale';
    const rank =
      x.loadPct === null ? null : pctDesc.findIndex((v) => Math.abs(v - x.loadPct!) < 1e-12) + 1;

    return {
      no: x.no,
      reportId: x.report.id,
      site: x.report.site,
      sensor: x.report.radar,
      radarCategory: x.radarCategory,
      remarkCategory: x.remarkCategory,
      type: x.report.frequency,
      active: x.report.active,
      manualLoad: x.report.load,
      nAll: x.nAll,
      nWeek: x.nWeek,
      timeWeek: x.timeWeek,
      timeAll: x.timeAll,
      timeBlend: x.timeBlend,
      timeVsBase: x.timeVsBase,
      radarScore: x.radarScore,
      timeScore: x.timeScore,
      remarkScore: x.remarkScore,
      rawScore: x.rawScore,
      loadPct: x.loadPct,
      histLoad: x.histLoad,
      eligible: x.eligible,
      pairNew: x.pairNew,
      pairOld: x.pairOld,
      appliedLoad,
      hardFlag,
      hardScore,
      source,
      rank,
    };
  });

  const byReportId: Record<string, MatrixRow> = {};
  for (const row of rows) {
    byReportId[row.reportId.toUpperCase()] = row;
  }

  return {
    windowStart,
    windowEndCalc,
    loadScaleRaw,
    loadScaleApplied,
    rows,
    byReportId,
  };
}
