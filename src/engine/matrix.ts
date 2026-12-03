import {
  HistoryEntry,
  MasterReport,
  MatrixRow,
  MatrixSettings,
  MatrixSummary,
  SystemSettings,
} from '../types/reporting';
import { addDaysISO, durationMinutes, formatDateISO } from './timeUtils';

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

export function computeHistoryRowScores(h: HistoryEntry, matrixCfg: MatrixSettings) {
  const timeMin = getEffectiveHistoryMinutes(h);
  const statusScore = matrixCfg.maps.status[h.status] ?? 1;
  const trendScore = matrixCfg.maps.trend[h.eventTrend] ?? 0;
  const connScore = matrixCfg.maps.conn[h.connection] ?? 0.5;
  const typeScore =
    h.reportType === 'Daily' || h.reportType === 'Weekly' || h.reportType === 'Biweekly'
      ? (matrixCfg.maps.type[h.reportType] ?? 0.5)
      : 0;
  const diffScore = matrixCfg.maps.diff[h.difficulty] ?? 0.33;
  return { timeMin, statusScore, trendScore, connScore, typeScore, diffScore };
}

export function computeLoadMatrix(
  master: MasterReport[],
  history: HistoryEntry[],
  matrixCfg: MatrixSettings,
  settings: SystemSettings
): MatrixSummary {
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

  // Precompute history scores & group by site|sensor|type
  type ScoredHist = {
    date: string;
    inWeek: boolean;
    timeMin: number | null;
    statusScore: number;
    trendScore: number;
    connScore: number;
    typeScore: number;
    diffScore: number;
  };

  const grouped = new Map<string, ScoredHist[]>();
  for (const h of history) {
    const key = `${normKeyPart(h.site)}||${normKeyPart(h.sensor)}||${normKeyPart(h.reportType)}`;
    const scores = computeHistoryRowScores(h, matrixCfg);
    const inWeek = h.date >= windowStart && h.date <= windowEndCalc;
    const item: ScoredHist = { date: h.date, inWeek, ...scores };
    const list = grouped.get(key);
    if (list) list.push(item);
    else grouped.set(key, [item]);
  }

  const avg = (nums: number[]): number | null => {
    if (nums.length === 0) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  };

  const blend = (weekNums: number[], allNums: number[], w: number): number | null => {
    const aAll = avg(allNums);
    if (aAll === null) return null;
    if (weekNums.length === 0) return aAll;
    const aWeek = avg(weekNums);
    if (aWeek === null) return aAll;
    return w * aWeek + (1 - w) * aAll;
  };

  const ww = Math.min(1, Math.max(0, matrixCfg.weekWeight));

  interface IntermediateRow {
    no: number;
    report: MasterReport;
    nAll: number;
    nWeek: number;
    timeWeek: number | null;
    timeAll: number | null;
    timeBlend: number | null;
    timeVsBase: number | null;
    fStatus: number | null;
    fTrend: number | null;
    fConn: number | null;
    fType: number | null;
    fDiff: number | null;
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

    const fStatus = blend(
      weekItems.map((x) => x.statusScore),
      items.map((x) => x.statusScore),
      ww
    );
    const fTrend = blend(
      weekItems.map((x) => x.trendScore),
      items.map((x) => x.trendScore),
      ww
    );
    const fConn = blend(
      weekItems.map((x) => x.connScore),
      items.map((x) => x.connScore),
      ww
    );
    const fType = blend(
      weekItems.map((x) => x.typeScore),
      items.map((x) => x.typeScore),
      ww
    );
    const fDiff = blend(
      weekItems.map((x) => x.diffScore),
      items.map((x) => x.diffScore),
      ww
    );

    return {
      no: idx + 1,
      report: r,
      nAll,
      nWeek,
      timeWeek,
      timeAll,
      timeBlend,
      timeVsBase,
      fStatus,
      fTrend,
      fConn,
      fType,
      fDiff,
    };
  });

  const sortedTimeBlends = inter
    .map((x) => x.timeBlend)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  const wSum =
    matrixCfg.weights.time +
    matrixCfg.weights.status +
    matrixCfg.weights.trend +
    matrixCfg.weights.conn +
    matrixCfg.weights.type +
    matrixCfg.weights.diff;

  const withScores = inter.map((x) => {
    const fTime = x.timeBlend === null ? null : percentRankInc(sortedTimeBlends, x.timeBlend);
    let rawScore: number | null = null;
    if (x.nAll > 0 && fTime !== null && wSum > 0) {
      rawScore =
        (matrixCfg.weights.time * fTime +
          matrixCfg.weights.status * (x.fStatus ?? 0) +
          matrixCfg.weights.trend * (x.fTrend ?? 0) +
          matrixCfg.weights.conn * (x.fConn ?? 0) +
          matrixCfg.weights.type * (x.fType ?? 0) +
          matrixCfg.weights.diff * (x.fDiff ?? 0)) /
        wSum;
    }
    return { ...x, fTime, rawScore };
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
    const pairNew = eligible && x.report.active && x.report.load > 0 && histLoad !== null ? histLoad : 0;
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
      type: x.report.frequency,
      active: x.report.active,
      manualLoad: x.report.load,
      nAll: x.nAll,
      nWeek: x.nWeek,
      timeWeek: x.timeWeek,
      timeAll: x.timeAll,
      timeBlend: x.timeBlend,
      timeVsBase: x.timeVsBase,
      fTime: x.fTime,
      fStatus: x.fStatus,
      fTrend: x.fTrend,
      fConn: x.fConn,
      fType: x.fType,
      fDiff: x.fDiff,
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
