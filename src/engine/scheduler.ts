import {
  AssignmentRecord,
  AssignmentType,
  GeneratedRun,
  MasterReport,
  MatrixSummary,
  PersonWorkloadRow,
  PersonnelPosition,
  PoolReport,
  RoleSummaryRow,
  RoleType,
  RosterEntry,
  ShiftSelection,
  SystemSettings,
  WarningItem,
  WorkingPerson,
} from '../types/reporting';
import {
  addDaysISO,
  detectShiftAt,
  effectiveEnd,
  effectiveStart,
  formatDisplayDate,
  inShift,
  minToText,
  parseTimeToMinutes,
  reportDueStatus,
  shiftRel,
} from './timeUtils';

interface EffectiveConfig {
  shiftMax: number;
  odMax: number;
  hybridMax: number;
  middayMax: number;
  dayStart: number;
  nightStart: number;
  biweeklyRef: string;
  rolePenalty: number;
  minPerLoad: number;
  windowMin: number;
  wTotal: number;
  wDeadline: number;
  wCount: number;
  contPenalty: number;
  capPenalty: number;
  deadlinePenalty: number;
  maxPasses: number;
  warnUtilPct: number;
  concWarnLoad: number;
  dsCutoff1: number;
  dsCutoff2: number;
  nsCutoff1: number;
  nsCutoff2: number;
  minGapMin: number;
  gapPenalty: number;
  endPenalty: number;
  reoptPasses: number;
  loadHist: boolean;
  loadScale: number;
  wHard: number;
  hardPrefType: string;
  hardPrefWeight: number;
}

function normRole(t: string): RoleType | '' {
  switch (t.trim().toUpperCase()) {
    case 'SHIFT':
    case 'SHIFT REPORTING':
      return 'SHIFT';
    case 'OD':
      return 'OD';
    case 'HYBRID':
      return 'HYBRID';
    case 'MIDDAY':
      return 'MIDDAY';
    case 'SPECIAL':
      return 'SPECIAL';
    default:
      return '';
  }
}

function normPref(t: string): string {
  const u = t.trim().toUpperCase();
  return u === 'SHIFT REPORTING' ? 'SHIFT' : u;
}

function roleBaseMax(role: string, s: SystemSettings): number {
  switch (role.trim().toUpperCase()) {
    case 'SHIFT':
      return s.SHIFT_MAX_LOAD;
    case 'OD':
      return s.OD_MAX_LOAD;
    case 'HYBRID':
      return s.HYBRID_MAX_LOAD;
    case 'MIDDAY':
      return s.MIDDAY_MAX_LOAD;
    default:
      return 0;
  }
}

export function getRoleDefaultMax(role: string, s: SystemSettings, loadScale: number): number {
  return roleBaseMax(role, s) * loadScale;
}

function buildEffectiveConfig(s: SystemSettings, loadScale: number): EffectiveConfig {
  const loadHist = s.LOAD_MODE !== 'Manual';
  const effScale = loadHist && loadScale > 0 ? loadScale : 1;
  const dayStart = parseTimeToMinutes(s.DAY_START_TIME).ok ? parseTimeToMinutes(s.DAY_START_TIME).minutes : 360;
  const nightStart = parseTimeToMinutes(s.NIGHT_START_TIME).ok ? parseTimeToMinutes(s.NIGHT_START_TIME).minutes : 1080;
  const dsCutoff1 = parseTimeToMinutes(s.DS_EARLY_CUTOFF_1).ok ? parseTimeToMinutes(s.DS_EARLY_CUTOFF_1).minutes : 600;
  const dsCutoff2 = parseTimeToMinutes(s.DS_EARLY_CUTOFF_2).ok ? parseTimeToMinutes(s.DS_EARLY_CUTOFF_2).minutes : 720;
  const nsCutoff1 = parseTimeToMinutes(s.NS_EARLY_CUTOFF_1).ok ? parseTimeToMinutes(s.NS_EARLY_CUTOFF_1).minutes : 1320;
  const nsCutoff2 = parseTimeToMinutes(s.NS_EARLY_CUTOFF_2).ok ? parseTimeToMinutes(s.NS_EARLY_CUTOFF_2).minutes : 0;

  return {
    shiftMax: s.SHIFT_MAX_LOAD,
    odMax: s.OD_MAX_LOAD,
    hybridMax: s.HYBRID_MAX_LOAD,
    middayMax: s.MIDDAY_MAX_LOAD,
    dayStart,
    nightStart,
    biweeklyRef: s.BIWEEKLY_REFERENCE_DATE || '2026-10-19',
    rolePenalty: s.ROLE_PENALTY,
    minPerLoad: s.MINUTES_PER_LOAD / effScale,
    windowMin: s.DEADLINE_WINDOW_MIN,
    wTotal: s.W_TOTAL,
    wDeadline: s.W_DEADLINE,
    wCount: s.W_COUNT,
    contPenalty: s.CONT_PENALTY,
    capPenalty: s.CAP_PENALTY / effScale,
    deadlinePenalty: s.DEADLINE_PENALTY,
    maxPasses: s.REBALANCE_MAX_PASSES,
    warnUtilPct: s.WARN_UTIL_PCT,
    concWarnLoad: s.CONC_WARN_LOAD * effScale,
    dsCutoff1,
    dsCutoff2,
    nsCutoff1,
    nsCutoff2,
    minGapMin: s.MIN_GAP_MIN,
    gapPenalty: s.GAP_PENALTY,
    endPenalty: s.END_PENALTY,
    reoptPasses: s.REOPT_PASSES,
    loadHist,
    loadScale: effScale,
    wHard: s.W_HARD,
    hardPrefType: normPref(s.HARD_PREF_TYPE),
    hardPrefWeight: s.HARD_PREF_WEIGHT,
  };
}

function isOffName(s: string): boolean {
  const l = s.trim().toLowerCase();
  return l === '' || l === 'off' || l === 'no' || l === '-' || l === 'n/a' || l === 'libur' || l === 'x';
}

function roleRank(role: RoleType): number {
  switch (role) {
    case 'SHIFT':
      return 1;
    case 'OD':
      return 2;
    case 'MIDDAY':
      return 3;
    case 'HYBRID':
      return 4;
    default:
      return 5;
  }
}

function prefOk(r: PoolReport, p: WorkingPerson): boolean {
  if (!r.prefRole) return true;
  return r.prefRole === p.role || r.prefRole === p.code.toUpperCase();
}

function isTimeEligible(
  pIdx: number,
  candReportIdx: number,
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  cfg: EffectiveConfig
): boolean {
  if (pIdx < 0 || pIdx >= personnel.length) return false;
  if (candReportIdx < 0 || candReportIdx >= reports.length) return false;
  const person = personnel[pIdx];
  if (person.role === 'SPECIAL') return false;
  if (reports[candReportIdx].loadVal <= 0) return true;

  let cum = person.startMin;
  for (let j = 0; j < reports.length; j += 1) {
    if (assign[j] === pIdx || j === candReportIdx) {
      const rep = reports[j];
      if (rep.loadVal > 0) {
        if (person.endMin > 0 && rep.deadlineMin > person.endMin) {
          return false;
        }
        cum += rep.loadVal * cfg.minPerLoad;
        if (cfg.minPerLoad > 0 && cum > rep.deadlineMin) {
          return false;
        }
        if (person.endMin > 0 && cum > person.endMin) {
          return false;
        }
      }
    }
  }
  return true;
}

function personCost(
  pIdx: number,
  skipIdx: number,
  addIdx: number,
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  cfg: EffectiveConfig
): number {
  const person = personnel[pIdx];
  const mx = person.maxLoad;
  let cum = person.startMin;
  let loadSum = 0;
  let hardSum = 0;
  let lateCnt = 0;
  let lateMin = 0;
  let cRole = 0;
  const sites = new Set<string>();
  const scrDl: number[] = [];
  const scrLd: number[] = [];

  for (let j = 0; j < reports.length; j += 1) {
    if ((assign[j] === pIdx && j !== skipIdx) || j === addIdx) {
      const rep = reports[j];
      if (rep.loadVal > 0) {
        scrDl.push(rep.deadlineMin);
        scrLd.push(rep.loadVal);
        loadSum += rep.loadVal;
        if (rep.isHard) hardSum += rep.loadVal;
        cum += rep.loadVal * cfg.minPerLoad;
        if (cfg.minPerLoad > 0 && cum > rep.deadlineMin) {
          lateCnt += 1;
          lateMin += cum - rep.deadlineMin;
        }
        if (!prefOk(rep, person)) {
          cRole += cfg.rolePenalty * rep.prefWeight;
        }
        sites.add(rep.site);
      }
    }
  }

  const k = scrDl.length;
  const nSites = sites.size;

  // Balanced report count
  let totalCap = 0;
  for (const per of personnel) {
    if (per.role !== 'SPECIAL' && per.maxLoad > 0) totalCap += per.maxLoad;
  }
  let cCount = 0;
  if (totalCap > 0 && mx > 0) {
    let targetCount = (reports.length * mx) / totalCap;
    if (targetCount < 1) targetCount = 1;
    const countRatio = k / targetCount;
    cCount = cfg.wCount * 100 * Math.pow(countRatio - 1, 2);
  }

  const over = loadSum - mx;
  const cCap = over > 0.000001 ? cfg.capPenalty * over : 0;

  let endCost = 0;
  if (person.endMin > 0 && cfg.minPerLoad > 0 && k > 0 && cum > person.endMin) {
    endCost = (cfg.endPenalty * (cum - person.endMin)) / 60;
  }

  const cLate = cfg.deadlinePenalty * lateCnt + lateMin;
  const cTot = mx > 0 ? cfg.wTotal * 100 * Math.pow(loadSum / mx - 0.8, 2) : cfg.wTotal * loadSum * 100;

  let sumSq = 0;
  for (let j = 0; j < k; j += 1) {
    let fw = 0;
    for (let m = j; m < k; m += 1) {
      if (scrDl[m] - scrDl[j] > cfg.windowMin) break;
      fw += scrLd[m];
    }
    sumSq += fw * fw;
  }
  const cDl = mx > 0 ? (cfg.wDeadline * 100 * sumSq) / (mx * mx) : cfg.wDeadline * 100 * sumSq;

  let gapCnt = 0;
  for (let j = 1; j < k; j += 1) {
    if (scrDl[j] - scrDl[j - 1] < cfg.minGapMin) gapCnt += 1;
  }

  const biasCost = person.loadBias * loadSum;
  const cCont = cfg.contPenalty * nSites;

  let hardCost = 0;
  if (cfg.wHard > 0 && hardSum > 0) {
    hardCost = mx > 0 ? cfg.wHard * 100 * Math.pow(hardSum / mx, 2) : cfg.wHard * 100 * hardSum;
  }

  return (
    cCap +
    cLate +
    cTot +
    cDl +
    cRole +
    cCont +
    cCount +
    cfg.gapPenalty * gapCnt +
    endCost +
    biasCost +
    hardCost
  );
}

function personLoadNow(pIdx: number, reports: PoolReport[], assign: number[]): number {
  let sum = 0;
  for (let j = 0; j < reports.length; j += 1) {
    if (assign[j] === pIdx) sum += reports[j].loadVal;
  }
  return sum;
}

function pickBestPerson(
  reportIdx: number,
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  cfg: EffectiveConfig
): { bestIdx: number; bestScore: number } {
  let bestIdx = -1;
  let bestScore = 0;

  // Pass 1: Strict time-eligible non-SPECIAL PICs
  for (let p = 0; p < personnel.length; p += 1) {
    if (personnel[p].role !== 'SPECIAL') {
      if (isTimeEligible(p, reportIdx, reports, personnel, assign, cfg)) {
        const sc =
          personCost(p, -1, reportIdx, reports, personnel, assign, cfg) -
          personCost(p, -1, -1, reports, personnel, assign, cfg);
        if (bestIdx === -1) {
          bestIdx = p;
          bestScore = sc;
        } else if (sc < bestScore - 0.000001) {
          bestIdx = p;
          bestScore = sc;
        } else if (Math.abs(sc - bestScore) <= 0.000001) {
          if (personLoadNow(p, reports, assign) < personLoadNow(bestIdx, reports, assign)) {
            bestIdx = p;
            bestScore = sc;
          }
        }
      }
    }
  }

  if (bestIdx >= 0) {
    return { bestIdx, bestScore };
  }

  // Pass 2: Fallback across all non-SPECIAL PICs so no radar/report is ever left unassigned
  for (let p = 0; p < personnel.length; p += 1) {
    if (personnel[p].role !== 'SPECIAL') {
      const sc =
        personCost(p, -1, reportIdx, reports, personnel, assign, cfg) -
        personCost(p, -1, -1, reports, personnel, assign, cfg);
      if (bestIdx === -1) {
        bestIdx = p;
        bestScore = sc;
      } else if (sc < bestScore - 0.000001) {
        bestIdx = p;
        bestScore = sc;
      } else if (Math.abs(sc - bestScore) <= 0.000001) {
        if (personLoadNow(p, reports, assign) < personLoadNow(bestIdx, reports, assign)) {
          bestIdx = p;
          bestScore = sc;
        }
      }
    }
  }

  return { bestIdx, bestScore };
}

function rebalancePasses(
  maxPasses: number,
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  types: AssignmentType[],
  cfg: EffectiveConfig
): void {
  if (personnel.length < 2 || reports.length < 1) return;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;

    for (let i = 0; i < reports.length; i += 1) {
      if (types[i] === 'AUTO' && assign[i] >= 0) {
        const p0 = assign[i];
        const wasEligibleOnP0 = isTimeEligible(p0, i, reports, personnel, assign, cfg);
        let bestQ = -1;
        let bestDelta = -0.000001;

        for (let q = 0; q < personnel.length; q += 1) {
          if (q !== p0 && personnel[q].role !== 'SPECIAL') {
            const before =
              personCost(p0, -1, -1, reports, personnel, assign, cfg) +
              personCost(q, -1, -1, reports, personnel, assign, cfg);
            assign[i] = q;
            if (!wasEligibleOnP0 || isTimeEligible(q, i, reports, personnel, assign, cfg)) {
              const after =
                personCost(p0, -1, -1, reports, personnel, assign, cfg) +
                personCost(q, -1, -1, reports, personnel, assign, cfg);
              const delta = after - before;
              if (delta < bestDelta) {
                bestDelta = delta;
                bestQ = q;
              }
            }
            assign[i] = p0;
          }
        }
        if (bestQ >= 0) {
          assign[i] = bestQ;
          improved = true;
        }
      }
    }

    for (let i = 0; i < reports.length - 1; i += 1) {
      for (let j = i + 1; j < reports.length; j += 1) {
        if (types[i] === 'AUTO' && types[j] === 'AUTO') {
          if (assign[i] >= 0 && assign[j] >= 0 && assign[i] !== assign[j]) {
            const p0 = assign[i];
            const q = assign[j];
            const bothEligibleBefore =
              isTimeEligible(p0, i, reports, personnel, assign, cfg) &&
              isTimeEligible(q, j, reports, personnel, assign, cfg);
            const before =
              personCost(p0, -1, -1, reports, personnel, assign, cfg) +
              personCost(q, -1, -1, reports, personnel, assign, cfg);
            assign[i] = q;
            assign[j] = p0;
            if (
              !bothEligibleBefore ||
              (isTimeEligible(q, i, reports, personnel, assign, cfg) &&
                isTimeEligible(p0, j, reports, personnel, assign, cfg))
            ) {
              const after =
                personCost(p0, -1, -1, reports, personnel, assign, cfg) +
                personCost(q, -1, -1, reports, personnel, assign, cfg);
              if (after < before - 0.000001) {
                improved = true;
              } else {
                assign[i] = p0;
                assign[j] = q;
              }
            } else {
              assign[i] = p0;
              assign[j] = q;
            }
          }
        }
      }
    }

    if (!improved) break;
  }
}

function totalObjective(
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  types: AssignmentType[],
  cfg: EffectiveConfig
): number {
  const UNASSIGNED_PENALTY = 1000000;
  let obj = 0;
  for (let p = 0; p < personnel.length; p += 1) {
    obj += personCost(p, -1, -1, reports, personnel, assign, cfg);
  }
  for (let i = 0; i < reports.length; i += 1) {
    if (types[i] === 'AUTO' && assign[i] < 0) {
      obj += UNASSIGNED_PENALTY;
    }
  }
  return obj;
}

function buildPoolAndPersonnel(
  shiftDate: string,
  isNight: boolean,
  master: MasterReport[],
  personnelList: PersonnelPosition[],
  roster: RosterEntry[],
  matrix: MatrixSummary,
  settings: SystemSettings,
  cfg: EffectiveConfig
): {
  reports: PoolReport[];
  personnel: WorkingPerson[];
  staticWarnings: WarningItem[];
} {
  const staticWarnings: WarningItem[] = [];
  let warnCounter = 1;
  const addStaticWarn = (
    category: WarningItem['category'],
    severity: WarningItem['severity'],
    message: string
  ) => {
    staticWarnings.push({ id: warnCounter++, category, severity, message, isStatic: true });
  };

  // Build Report Pool
  const seenIds = new Set<string>();
  const reports: PoolReport[] = [];

  for (const row of master) {
    const id = row.id.trim();
    if (!id) continue;
    if (!row.active) continue;
    if (seenIds.has(id.toUpperCase())) {
      addStaticWarn('DATA', 'WARNING', `Duplicate Report_ID '${id}' - duplicate row ignored.`);
      continue;
    }
    seenIds.add(id.toUpperCase());

    const parsedDl = parseTimeToMinutes(row.deadline);
    let mins = parsedDl.ok ? parsedDl.minutes : 1439;
    if (!parsedDl.ok) {
      addStaticWarn('DATA', 'WARNING', `Report ${id}: invalid Deadline - assumed 23:59.`);
    }

    if (!inShift(mins, isNight, cfg.dayStart, cfg.nightStart)) continue;

    const rd = isNight && mins <= cfg.dayStart ? addDaysISO(shiftDate, 1) : shiftDate;
    const dueStatus = reportDueStatus(row.frequency, row.scheduleDetail, rd, cfg.biweeklyRef);
    if (dueStatus < 0) {
      addStaticWarn(
        'DATA',
        'WARNING',
        `Report ${id}: unrecognised Frequency / Schedule_Detail ('${row.frequency}' / '${row.scheduleDetail}') - report excluded.`
      );
      continue;
    }
    if (dueStatus === 1) {
      const fixedTo = row.assignTo.trim().toUpperCase();
      let ld = Number.isFinite(row.load) && row.load >= 0 ? row.load : 1;
      if (row.load < 0 || Number.isNaN(row.load)) {
        addStaticWarn('DATA', 'WARNING', `Report ${id}: invalid Load - assumed 1.0.`);
      }

      let hardScore = 0;
      let isHard = false;
      if (cfg.loadHist) {
        const mRow = matrix.byReportId[id.toUpperCase()];
        if (mRow) {
          ld = mRow.appliedLoad;
          hardScore = mRow.hardScore ?? 0;
          isHard = mRow.hardFlag;
        }
      }

      let prefTxt = row.preferredRole.trim();
      let prefRole = normPref(prefTxt);
      let prefWeight = row.rolePriority !== null && row.rolePriority >= 0 ? row.rolePriority : 1;

      if (!fixedTo && isHard && cfg.hardPrefType && !prefTxt) {
        prefTxt = cfg.hardPrefType;
        prefRole = normPref(prefTxt);
        prefWeight = cfg.hardPrefWeight;
      }

      reports.push({
        index: 0,
        id,
        site: row.site.trim(),
        radar: row.radar.trim(),
        reportName: row.reportName.trim(),
        frequency: row.frequency,
        deadlineMin: shiftRel(mins, isNight, cfg.dayStart),
        loadVal: ld,
        prefTxt,
        prefRole,
        prefWeight,
        fixedTo,
        remark: row.remark.trim(),
        additionalNote: row.additionalNote.trim(),
        hardScore,
        isHard,
      });
    }
  }

  if (reports.length === 0) {
    addStaticWarn('DATA', 'WARNING', `No reports are due in this shift (${formatDisplayDate(shiftDate)}).`);
  }

  // Sort: Deadline ascending, Load descending, ID ascending
  reports.sort((a, b) => {
    if (a.deadlineMin !== b.deadlineMin) return a.deadlineMin - b.deadlineMin;
    if (a.loadVal !== b.loadVal) return b.loadVal - a.loadVal;
    return a.id.localeCompare(b.id, undefined, { sensitivity: 'base' });
  });
  reports.forEach((r, idx) => {
    r.index = idx;
  });

  // Build Available Personnel
  const rosterMap = new Map<string, RosterEntry>();
  for (const r of roster) {
    rosterMap.set(r.code.trim().toUpperCase(), r);
  }

  const seenCodes = new Set<string>();
  const personnel: WorkingPerson[] = [];
  let nShift = 0;

  for (const pos of personnelList) {
    const code = pos.code.trim();
    if (!code) continue;
    if (seenCodes.has(code.toUpperCase())) {
      addStaticWarn('STAFF', 'WARNING', `Duplicate Code '${code}' in Personnel - second row ignored.`);
      continue;
    }
    seenCodes.add(code.toUpperCase());

    const rEntry = rosterMap.get(code.toUpperCase());
    let who = rEntry ? (isNight ? rEntry.nightName : rEntry.dayName).trim() : '';
    if (isOffName(who)) who = '';
    if (!who) continue;

    const tp = normRole(pos.type);
    if (!pos.active) {
      addStaticWarn('STAFF', 'INFO', `Position ${code} is inactive in Personnel - excluded.`);
      continue;
    }
    if (!tp) {
      addStaticWarn(
        'STAFF',
        'WARNING',
        `Position ${code}: Type must be SHIFT, OD, HYBRID, MIDDAY or SPECIAL - excluded.`
      );
      continue;
    }

    const mx =
      pos.maxLoadOverride !== null && pos.maxLoadOverride > 0
        ? pos.maxLoadOverride
        : getRoleDefaultMax(tp, settings, cfg.loadScale);

    personnel.push({
      index: 0,
      code,
      displayName: who,
      rawName: who,
      positionName: pos.positionName.trim(),
      group: pos.group.trim(),
      role: tp,
      maxLoad: mx,
      startMin: effectiveStart(pos.startTime, isNight, cfg.dayStart, cfg.nightStart),
      endMin: effectiveEnd(pos.maxEndTime, isNight, cfg.dayStart),
      loadBias: Number.isFinite(pos.loadBias) ? pos.loadBias : 0,
    });
    if (tp === 'SHIFT') nShift += 1;
  }

  if (nShift !== 3) {
    addStaticWarn(
      'STAFF',
      'WARNING',
      `Expected 3 Shift Reporting positions on duty but ${nShift} have a name on the roster.`
    );
  }
  if (personnel.length === 0) {
    addStaticWarn(
      'CAPACITY',
      'CRITICAL',
      'Nobody is on the roster for this shift - reports cannot be assigned.'
    );
  }

  // Disambiguate duplicate names
  const dup = new Array<boolean>(personnel.length).fill(false);
  for (let i = 0; i < personnel.length - 1; i += 1) {
    for (let j = i + 1; j < personnel.length; j += 1) {
      if (personnel[i].displayName.toLowerCase() === personnel[j].displayName.toLowerCase()) {
        dup[i] = true;
        dup[j] = true;
      }
    }
  }
  for (let i = 0; i < personnel.length; i += 1) {
    if (dup[i]) {
      personnel[i].displayName = `${personnel[i].displayName} (${personnel[i].code})`;
    }
  }

  // Stable sort by role rank
  personnel.sort((a, b) => roleRank(a.role) - roleRank(b.role));
  personnel.forEach((p, idx) => {
    p.index = idx;
  });

  return { reports, personnel, staticWarnings };
}

function finalizeRun(
  shiftDate: string,
  isNight: boolean,
  reports: PoolReport[],
  personnel: WorkingPerson[],
  assign: number[],
  types: AssignmentType[],
  staticWarnings: WarningItem[],
  settings: SystemSettings,
  cfg: EffectiveConfig,
  statusPrefix: string
): GeneratedRun {
  const nP = personnel.length;
  const nR = reports.length;

  const pLoad = new Array<number>(nP).fill(0);
  const pEarly1 = new Array<number>(nP).fill(0);
  const pEarly2 = new Array<number>(nP).fill(0);
  const pCnt = new Array<number>(nP).fill(0);
  const pLastDone = new Array<number>(nP).fill(0);
  const pCrit = new Array<boolean>(nP).fill(false);
  const pWarn = new Array<boolean>(nP).fill(false);

  const rDone = new Array<number>(nR).fill(0);
  const rLate = new Array<number>(nR).fill(0);

  const rawCutoff1 = isNight ? cfg.nsCutoff1 : cfg.dsCutoff1;
  const rawCutoff2 = isNight ? cfg.nsCutoff2 : cfg.dsCutoff2;
  const cutoff1Rel = shiftRel(rawCutoff1, isNight, cfg.dayStart);
  const cutoff2Rel = shiftRel(rawCutoff2, isNight, cfg.dayStart);

  for (let i = 0; i < nR; i += 1) {
    const p = assign[i];
    if (p >= 0) {
      pLoad[p] += reports[i].loadVal;
      pCnt[p] += 1;
      if (reports[i].deadlineMin <= cutoff1Rel) pEarly1[p] += reports[i].loadVal;
      if (reports[i].deadlineMin <= cutoff2Rel) pEarly2[p] += reports[i].loadVal;
    }
  }

  for (let p = 0; p < nP; p += 1) {
    let cum = personnel[p].startMin;
    for (let i = 0; i < nR; i += 1) {
      if (assign[i] === p && reports[i].loadVal > 0) {
        cum += reports[i].loadVal * cfg.minPerLoad;
        rDone[i] = Math.round(cum);
        pLastDone[p] = Math.round(cum);
        if (cfg.minPerLoad > 0 && cum > reports[i].deadlineMin) {
          rLate[i] = Math.max(1, Math.round(cum - reports[i].deadlineMin));
        }
      }
    }
  }

  const warnings: WarningItem[] = staticWarnings.map((w, idx) => ({ ...w, id: idx + 1 }));
  const addWarn = (
    category: WarningItem['category'],
    severity: WarningItem['severity'],
    message: string
  ) => {
    warnings.push({ id: warnings.length + 1, category, severity, message });
  };

  const shiftEndMin = isNight ? cfg.dayStart + 1440 : cfg.nightStart;

  if (nP > 0) {
    let totCap = 0;
    let totLoad = 0;

    for (let p = 0; p < nP; p += 1) {
      totCap += personnel[p].maxLoad;
      totLoad += pLoad[p];

      if (pLoad[p] > personnel[p].maxLoad + 0.0001) {
        addWarn(
          'CAPACITY',
          'CRITICAL',
          `Position ${personnel[p].code} exceeds recommended load: ${pLoad[p].toFixed(2)} > ${personnel[p].maxLoad.toFixed(2)}.`
        );
        pCrit[p] = true;
      } else if (personnel[p].maxLoad > 0 && (pLoad[p] / personnel[p].maxLoad) * 100 >= cfg.warnUtilPct) {
        addWarn(
          'CAPACITY',
          'WARNING',
          `Position ${personnel[p].code} is at ${Math.round((pLoad[p] / personnel[p].maxLoad) * 100)}% of capacity.`
        );
        pWarn[p] = true;
      }

      if (pCnt[p] > 0 && cfg.minPerLoad > 0) {
        const lim = personnel[p].endMin > 0 ? personnel[p].endMin : shiftEndMin;
        if (pLastDone[p] > lim) {
          if (personnel[p].endMin > 0) {
            addWarn(
              'CAPACITY',
              'CRITICAL',
              `${personnel[p].displayName} is projected to finish at ${minToText(pLastDone[p])}, after Max_End_Time ${minToText(lim)}.`
            );
            pCrit[p] = true;
          } else {
            addWarn(
              'CAPACITY',
              'WARNING',
              `${personnel[p].displayName} is projected to finish at ${minToText(pLastDone[p])}, after the end of the shift (${minToText(lim)}).`
            );
            pWarn[p] = true;
          }
        }
      }
    }

    const roles: Array<'SHIFT' | 'OD' | 'HYBRID' | 'MIDDAY'> = ['SHIFT', 'OD', 'HYBRID', 'MIDDAY'];
    for (const rName of roles) {
      let capR = 0;
      let loadR = 0;
      let cntR = 0;
      for (let p = 0; p < nP; p += 1) {
        if (personnel[p].role === rName) {
          cntR += 1;
          capR += personnel[p].maxLoad;
          loadR += pLoad[p];
        }
      }
      if (cntR > 0 && loadR > capR + 0.0001) {
        addWarn(
          'CAPACITY',
          'CRITICAL',
          `${rName} capacity exceeded: assigned ${loadR.toFixed(2)} > capacity ${capR.toFixed(2)}.`
        );
      }
    }

    if (totLoad > totCap + 0.0001) {
      addWarn(
        'CAPACITY',
        'CRITICAL',
        `Total workload ${totLoad.toFixed(2)} exceeds total team capacity ${totCap.toFixed(2)}.`
      );
    }

    for (let i = 0; i < nR; i += 1) {
      const p = assign[i];
      const isFixed = types[i] === 'FIXED' || Boolean(reports[i].fixedTo);
      if (p >= 0) {
        const lockedExceedsCap = isFixed && pLoad[p] > personnel[p].maxLoad + 0.0001;
        const lockedPastEnd =
          isFixed &&
          personnel[p].endMin > 0 &&
          (reports[i].deadlineMin > personnel[p].endMin ||
            (rDone[i] > 0 && rDone[i] > personnel[p].endMin));

        if (isFixed && (rLate[i] > 0 || lockedPastEnd)) {
          addWarn(
            'DEADLINE',
            'CRITICAL',
            `LOCKED ASSIGNMENT CONFLICT: Report ${reports[i].id} locked to ${personnel[p].code} (${personnel[p].displayName}) cannot meet deadline / Max_End_Time (projected ${minToText(rDone[i])}, deadline ${minToText(reports[i].deadlineMin)}${personnel[p].endMin > 0 ? `, Max_End ${minToText(personnel[p].endMin)}` : ''}).`
          );
          pCrit[p] = true;
        } else if (rLate[i] > 0) {
          addWarn(
            'DEADLINE',
            'CRITICAL',
            `Report ${reports[i].id} (${reports[i].site} ${reports[i].radar}) is projected done at ${minToText(rDone[i])}, ${rLate[i]} min after deadline ${minToText(reports[i].deadlineMin)} (${personnel[p].displayName}).`
          );
          pCrit[p] = true;
        }

        if (lockedExceedsCap) {
          addWarn(
            'CAPACITY',
            'CRITICAL',
            `LOCKED ASSIGNMENT CONFLICT: Report ${reports[i].id} locked to ${personnel[p].code} (${personnel[p].displayName}) exceeds capacity (${pLoad[p].toFixed(2)} > ${personnel[p].maxLoad.toFixed(2)}).`
          );
          pCrit[p] = true;
        }
      } else if (reports[i].fixedTo || isFixed) {
        addWarn(
          'CAPACITY',
          'CRITICAL',
          `LOCKED ASSIGNMENT CONFLICT: Report ${reports[i].id} locked to ${reports[i].fixedTo || 'PIC'}, who is unavailable on duty in this shift (load ${reports[i].loadVal.toFixed(2)} retained, NOT moved).`
        );
      } else {
        addWarn('CAPACITY', 'CRITICAL', `Report ${reports[i].id} is NOT assigned.`);
      }
    }

    if (cfg.minPerLoad > 0) {
      let demand = 0;
      let nInf = 0;
      for (let i = 0; i < nR; i += 1) {
        demand += reports[i].loadVal;
        const isLast = i === nR - 1 || reports[i + 1].deadlineMin !== reports[i].deadlineMin;
        if (isLast) {
          let supply = 0;
          for (let p = 0; p < nP; p += 1) {
            let avail = (reports[i].deadlineMin - personnel[p].startMin) / cfg.minPerLoad;
            if (avail < 0) avail = 0;
            if (avail > personnel[p].maxLoad) avail = personnel[p].maxLoad;
            supply += avail;
          }
          if (demand > supply + 0.0001 && nInf < 5) {
            nInf += 1;
            addWarn(
              'DEADLINE',
              'CRITICAL',
              `Deadline infeasible by ${minToText(reports[i].deadlineMin)}: load due ${demand.toFixed(2)} > team capacity by then ${supply.toFixed(2)}.`
            );
          }
        }
      }
    }

    for (let p = 0; p < nP; p += 1) {
      let bestW = 0;
      let bs = 0;
      let be = 0;
      for (let i = 0; i < nR; i += 1) {
        if (assign[i] === p) {
          let fw = 0;
          let lastDl = reports[i].deadlineMin;
          for (let j = i; j < nR; j += 1) {
            if (reports[j].deadlineMin - reports[i].deadlineMin > cfg.windowMin) break;
            if (assign[j] === p) {
              fw += reports[j].loadVal;
              lastDl = reports[j].deadlineMin;
            }
          }
          if (fw > bestW + 0.0001) {
            bestW = fw;
            bs = reports[i].deadlineMin;
            be = lastDl;
          }
        }
      }
      if (bestW > cfg.concWarnLoad + 0.0001) {
        addWarn(
          'DEADLINE',
          'WARNING',
          `Deadline concentration detected between ${minToText(bs)}-${minToText(be)}: ${personnel[p].displayName} has ${bestW.toFixed(2)} load due within ${cfg.windowMin} min.`
        );
        pWarn[p] = true;
      }
    }

    let nGapShown = 0;
    let nGapTotal = 0;
    for (let p = 0; p < nP; p += 1) {
      let prevI = -1;
      for (let i = 0; i < nR; i += 1) {
        if (assign[i] === p && reports[i].loadVal > 0) {
          if (prevI >= 0 && reports[i].deadlineMin - reports[prevI].deadlineMin < cfg.minGapMin) {
            nGapTotal += 1;
            pWarn[p] = true;
            if (nGapShown < 8) {
              nGapShown += 1;
              addWarn(
                'DEADLINE',
                'WARNING',
                `Back-to-back reports on ${personnel[p].code}: ${reports[prevI].id} (${minToText(reports[prevI].deadlineMin)}) and ${reports[i].id} (${minToText(reports[i].deadlineMin)}) are ${reports[i].deadlineMin - reports[prevI].deadlineMin} min apart (minimum ${cfg.minGapMin}).`
              );
            }
          }
          prevI = i;
        }
      }
    }
    if (nGapTotal > nGapShown) {
      addWarn('DEADLINE', 'WARNING', `${nGapTotal - nGapShown} more back-to-back pair(s) not listed.`);
    }

    const countRole = (role: string) =>
      personnel.filter((per) => per.role === role || per.code.toUpperCase() === role).length;

    for (let i = 0; i < nR; i += 1) {
      const p = assign[i];
      if (p >= 0 && !prefOk(reports[i], personnel[p])) {
        const why =
          countRole(reports[i].prefRole) === 0
            ? `no ${reports[i].prefRole} personnel are working on this date`
            : types[i] === 'MANUAL'
            ? 'manual assignment'
            : 'preferred role capacity / deadline balance was insufficient';
        addWarn(
          'ROLE',
          'WARNING',
          `Report ${reports[i].id} assigned to non-preferred role (${personnel[p].role} instead of ${reports[i].prefRole}) because ${why}. Person: ${personnel[p].displayName}.`
        );
      }
    }
  }

  const assignments: Record<string, AssignmentRecord> = {};
  let nonPrefCount = 0;
  for (let i = 0; i < nR; i += 1) {
    const p = assign[i];
    const score =
      p >= 0
        ? Math.round(
            (personCost(p, -1, -1, reports, personnel, assign, cfg) -
              personCost(p, i, -1, reports, personnel, assign, cfg)) *
              100
          ) / 100
        : 0;

    const isFixed = types[i] === 'FIXED' || Boolean(reports[i].fixedTo);
    let rowStatus = '';
    if (p < 0) {
      rowStatus = isFixed ? 'LOCKED ASSIGNMENT CONFLICT; PIC UNAVAILABLE' : 'UNASSIGNED';
    } else {
      const parts: string[] = [];
      const pastEnd =
        isFixed &&
        personnel[p].endMin > 0 &&
        (reports[i].deadlineMin > personnel[p].endMin ||
          (rDone[i] > 0 && rDone[i] > personnel[p].endMin));
      const overCap = pLoad[p] > personnel[p].maxLoad + 0.0001;
      if (isFixed && (rLate[i] > 0 || overCap || pastEnd)) {
        parts.push('LOCKED ASSIGNMENT CONFLICT');
      }
      if (rLate[i] > 0) parts.push(`LATE +${rLate[i]} min`);
      if (pastEnd && rLate[i] === 0) parts.push('PAST MAX_END_TIME');
      if (overCap) parts.push('OVER CAPACITY');
      if (!prefOk(reports[i], personnel[p])) {
        parts.push('NON-PREF ROLE');
        nonPrefCount += 1;
      }
      rowStatus = parts.length > 0 ? parts.join('; ') : 'OK';
    }

    assignments[reports[i].id] = {
      reportId: reports[i].id,
      personCode: p >= 0 ? personnel[p].code : '',
      personName: p >= 0 ? personnel[p].displayName : '',
      type: types[i],
      score,
      doneMin: rDone[i],
      lateMin: rLate[i],
      rowStatus,
    };
  }

  const rolesList: Array<'SHIFT' | 'OD' | 'HYBRID' | 'MIDDAY'> = ['SHIFT', 'OD', 'HYBRID', 'MIDDAY'];
  const roleSummary: RoleSummaryRow[] = rolesList.map((rName) => {
    let people = 0;
    let capacity = 0;
    let assignedLoad = 0;
    for (let p = 0; p < nP; p += 1) {
      if (personnel[p].role === rName) {
        people += 1;
        capacity += personnel[p].maxLoad;
        assignedLoad += pLoad[p];
      }
    }
    const utilization = capacity > 0 ? assignedLoad / capacity : 0;
    let status: RoleSummaryRow['status'] = 'N/A';
    if (capacity > 0) {
      if (assignedLoad > capacity + 0.0001) status = 'CRITICAL';
      else if (utilization * 100 >= cfg.warnUtilPct) status = 'WARNING';
      else status = 'OK';
    }
    return { role: rName, people, capacity, assignedLoad, utilization, status };
  });

  const personWorkloads: PersonWorkloadRow[] = personnel.map((per, p) => ({
    code: per.code,
    displayName: per.displayName,
    rawName: per.rawName,
    positionName: per.positionName,
    group: per.group,
    role: per.role,
    maxLoad: per.maxLoad,
    assignedLoad: pLoad[p],
    utilization: per.maxLoad > 0 ? pLoad[p] / per.maxLoad : 0,
    early1Load: pEarly1[p],
    early2Load: pEarly2[p],
    reportCount: pCnt[p],
    lastDoneMin: pLastDone[p],
    status: pCrit[p] ? 'CRITICAL' : pWarn[p] ? 'WARNING' : 'OK',
  }));

  const totalLoad = reports.reduce((s, r) => s + r.loadVal, 0);
  let highV = 0;
  let lowV = 0;
  let highN = '';
  let lowN = '';
  for (let p = 0; p < nP; p += 1) {
    if (p === 0) {
      highV = pLoad[p];
      lowV = pLoad[p];
      highN = personnel[p].displayName;
      lowN = personnel[p].displayName;
    } else {
      if (pLoad[p] > highV) {
        highV = pLoad[p];
        highN = personnel[p].displayName;
      }
      if (pLoad[p] < lowV) {
        lowV = pLoad[p];
        lowN = personnel[p].displayName;
      }
    }
  }

  let deadlineWarnCount = 0;
  let capacityWarnCount = 0;
  let overallStatus: 'OK' | 'WARNING' | 'CRITICAL' = 'OK';
  for (const w of warnings) {
    if (w.category === 'DEADLINE') deadlineWarnCount += 1;
    if (w.category === 'CAPACITY') capacityWarnCount += 1;
    if (w.severity === 'CRITICAL') overallStatus = 'CRITICAL';
    else if (w.severity === 'WARNING' && overallStatus !== 'CRITICAL') overallStatus = 'WARNING';
  }

  const objCost = totalObjective(reports, personnel, assign, types, cfg);
  const nCrit = warnings.filter((w) => w.severity === 'CRITICAL').length;
  const nWarn = warnings.filter((w) => w.severity === 'WARNING').length;
  const shiftTitle = isNight ? 'Nightshift' : 'Dayshift';

  return {
    generatedAt: new Date().toISOString(),
    shiftDate,
    isNight,
    shiftTitle,
    loadMode: settings.LOAD_MODE,
    loadScale: cfg.loadScale,
    effectiveMinPerLoad: cfg.minPerLoad,
    cutoff1Min: cutoff1Rel,
    cutoff2Min: cutoff2Rel,
    totalObjective: objCost,
    reports,
    personnel,
    assignments,
    warnings,
    staticWarnings,
    roleSummary,
    personWorkloads,
    totalReports: nR,
    totalLoad,
    highestLoad: { value: highV, name: highN },
    lowestLoad: { value: lowV, name: lowN },
    averageLoad: nP > 0 ? totalLoad / nP : 0,
    deadlineWarnCount,
    capacityWarnCount,
    nonPrefCount,
    overallStatus,
    statusLine: `${statusPrefix} | ${shiftTitle} | ${nR} reports | ${nP} positions | ${nCrit} critical, ${nWarn} warnings`,
  };
}

export function resolveInputShiftAndDate(
  manualDate: string,
  shiftSel: ShiftSelection,
  settings: SystemSettings
): { shiftDate: string; isNight: boolean } {
  const dayStart = parseTimeToMinutes(settings.DAY_START_TIME).ok
    ? parseTimeToMinutes(settings.DAY_START_TIME).minutes
    : 360;
  const nightStart = parseTimeToMinutes(settings.NIGHT_START_TIME).ok
    ? parseTimeToMinutes(settings.NIGHT_START_TIME).minutes
    : 1080;

  const auto = detectShiftAt(new Date(), dayStart, nightStart);
  let isNight = auto.isNight;
  if (shiftSel === 'Day') isNight = false;
  else if (shiftSel === 'Night') isNight = true;

  let shiftDate = manualDate.trim();
  if (!shiftDate) {
    shiftDate = isNight === auto.isNight ? auto.shiftDate : detectShiftAt(new Date(), dayStart, nightStart).shiftDate;
  }
  return { shiftDate, isNight };
}

export function generateReportingList(
  manualDate: string,
  shiftSel: ShiftSelection,
  master: MasterReport[],
  personnelList: PersonnelPosition[],
  roster: RosterEntry[],
  matrix: MatrixSummary,
  settings: SystemSettings
): GeneratedRun {
  const cfg = buildEffectiveConfig(settings, matrix.loadScaleApplied);
  const { shiftDate, isNight } = resolveInputShiftAndDate(manualDate, shiftSel, settings);
  const { reports, personnel, staticWarnings } = buildPoolAndPersonnel(
    shiftDate,
    isNight,
    master,
    personnelList,
    roster,
    matrix,
    settings,
    cfg
  );

  const assign = new Array<number>(reports.length).fill(-1);
  const types = new Array<AssignmentType>(reports.length).fill('AUTO');

  const personIdxByCode = (code: string): number =>
    personnel.findIndex((p) => p.code.toUpperCase() === code.toUpperCase());

  for (let i = 0; i < reports.length; i += 1) {
    if (reports[i].fixedTo) {
      types[i] = 'FIXED';
      assign[i] = personIdxByCode(reports[i].fixedTo);
    }
  }

  if (personnel.length > 0) {
    for (let i = 0; i < reports.length; i += 1) {
      if (types[i] !== 'FIXED') {
        const { bestIdx } = pickBestPerson(i, reports, personnel, assign, cfg);
        assign[i] = bestIdx;
        types[i] = 'AUTO';
      }
    }
    rebalancePasses(cfg.maxPasses, reports, personnel, assign, types, cfg);
  }

  return finalizeRun(
    shiftDate,
    isNight,
    reports,
    personnel,
    assign,
    types,
    staticWarnings,
    settings,
    cfg,
    `Generated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  );
}

export function recalculateWithOverrides(
  prevRun: GeneratedRun,
  overrideReportId: string | null,
  newPersonCode: string | null,
  settings: SystemSettings,
  matrix: MatrixSummary,
  master?: MasterReport[],
  personnelList?: PersonnelPosition[]
): GeneratedRun {
  const cfg = buildEffectiveConfig(settings, matrix.loadScaleApplied);

  const posByCode = new Map<string, PersonnelPosition>();
  if (personnelList) {
    for (const pos of personnelList) {
      posByCode.set(pos.code.trim().toUpperCase(), pos);
    }
  }

  const personnel = prevRun.personnel.map((per) => {
    const pos = posByCode.get(per.code.toUpperCase());
    if (pos) {
      const mx =
        pos.maxLoadOverride !== null && pos.maxLoadOverride > 0
          ? pos.maxLoadOverride
          : getRoleDefaultMax(per.role, settings, cfg.loadScale);
      return { ...per, maxLoad: mx };
    }
    return per;
  });

  const masterById = new Map<string, MasterReport>();
  if (master) {
    for (const m of master) {
      masterById.set(m.id.trim().toUpperCase(), m);
    }
  }

  const reports = prevRun.reports.map((r) => {
    const mRow = matrix.byReportId[r.id.toUpperCase()];
    const masterRow = masterById.get(r.id.toUpperCase());

    let ld = r.loadVal;
    let hardScore = r.hardScore;
    let isHard = r.isHard;

    if (cfg.loadHist && mRow) {
      ld = mRow.appliedLoad;
      hardScore = mRow.hardScore ?? 0;
      isHard = mRow.hardFlag;
    } else if (!cfg.loadHist && masterRow) {
      ld = Number.isFinite(masterRow.load) && masterRow.load >= 0 ? masterRow.load : ld;
      hardScore = 0;
      isHard = false;
    }

    const fixedTo = masterRow ? masterRow.assignTo.trim().toUpperCase() : r.fixedTo;

    return {
      ...r,
      loadVal: ld,
      hardScore,
      isHard,
      fixedTo,
    };
  });

  const assign = reports.map((r) => {
    const rec = prevRun.assignments[r.id];
    if (!rec || !rec.personCode) return -1;
    return personnel.findIndex((p) => p.code === rec.personCode);
  });

  const types: AssignmentType[] = reports.map((r) => {
    const rec = prevRun.assignments[r.id];
    return rec ? rec.type : 'AUTO';
  });

  // Sync Assign To locks from MasterReport so changes in Assign To take effect immediately on Recalculate
  for (let i = 0; i < reports.length; i += 1) {
    const fixedTo = reports[i].fixedTo;
    if (fixedTo) {
      types[i] = 'FIXED';
      assign[i] = personnel.findIndex((p) => p.code.toUpperCase() === fixedTo);
    } else if (types[i] === 'FIXED') {
      // Previously locked in MasterReport, now switched back to AUTO
      types[i] = 'AUTO';
      if (assign[i] < 0 || personnel[assign[i]]?.role === 'SPECIAL') {
        const { bestIdx } = pickBestPerson(i, reports, personnel, assign, cfg);
        assign[i] = bestIdx;
      }
    }
  }

  if (overrideReportId !== null && newPersonCode !== null) {
    const rIdx = reports.findIndex((r) => r.id === overrideReportId);
    const pIdx = personnel.findIndex((p) => p.code === newPersonCode);
    if (rIdx >= 0 && pIdx >= 0 && types[rIdx] !== 'FIXED') {
      assign[rIdx] = pIdx;
      types[rIdx] = 'MANUAL';
    }
  }

  const nManual = types.filter((t) => t === 'MANUAL').length;
  return finalizeRun(
    prevRun.shiftDate,
    prevRun.isNight,
    reports,
    personnel,
    assign,
    types,
    prevRun.staticWarnings,
    settings,
    cfg,
    `Recalculated (${nManual} manual override${nManual === 1 ? '' : 's'})`
  );
}

export function reoptimizeAssignments(
  prevRun: GeneratedRun,
  settings: SystemSettings,
  matrix: MatrixSummary
): { run: GeneratedRun; improved: boolean; oldCost: number; newCost: number } {
  const cfg = buildEffectiveConfig(settings, matrix.loadScaleApplied);
  const reports = prevRun.reports;
  const personnel = prevRun.personnel;

  if (personnel.length < 2 || reports.length < 1) {
    return {
      run: prevRun,
      improved: false,
      oldCost: prevRun.totalObjective,
      newCost: prevRun.totalObjective,
    };
  }

  const saveA = reports.map((r) => {
    const rec = prevRun.assignments[r.id];
    if (!rec || !rec.personCode) return -1;
    return personnel.findIndex((p) => p.code === rec.personCode);
  });
  const types: AssignmentType[] = reports.map((r) => {
    const rec = prevRun.assignments[r.id];
    return rec ? rec.type : 'AUTO';
  });

  const startCost = totalObjective(reports, personnel, saveA, types, cfg);
  let bestCost = startCost;
  let bestA = [...saveA];

  const n = reports.length;
  for (let strat = 1; strat <= 4; strat += 1) {
    const assign = saveA.map((p, idx) => (types[idx] === 'AUTO' ? -1 : p));
    let order: number[] = [];

    if (strat === 1) {
      order = Array.from({ length: n }, (_, i) => i);
    } else if (strat === 2) {
      order = Array.from({ length: n }, (_, i) => i).sort(
        (a, b) => reports[b].loadVal - reports[a].loadVal
      );
    } else if (strat === 3) {
      order = Array.from({ length: n }, (_, i) => n - 1 - i);
    } else {
      for (let i = 0; i < n; i += 2) order.push(i);
      for (let i = 1; i < n; i += 2) order.push(i);
    }

    for (const i of order) {
      if (types[i] === 'AUTO') {
        const { bestIdx } = pickBestPerson(i, reports, personnel, assign, cfg);
        assign[i] = bestIdx;
        if (assign[i] < 0 && saveA[i] >= 0 && personnel[saveA[i]]?.role !== 'SPECIAL') {
          assign[i] = saveA[i];
        }
      }
    }

    rebalancePasses(cfg.reoptPasses, reports, personnel, assign, types, cfg);
    const c = totalObjective(reports, personnel, assign, types, cfg);
    if (c < bestCost - 0.000001) {
      bestCost = c;
      bestA = [...assign];
    }
  }

  const improved = bestCost < startCost - 0.000001;
  const finalRun = finalizeRun(
    prevRun.shiftDate,
    prevRun.isNight,
    reports,
    personnel,
    bestA,
    types,
    prevRun.staticWarnings,
    settings,
    cfg,
    improved
      ? `Iterated (cost ${Math.round(startCost).toLocaleString()} -> ${Math.round(bestCost).toLocaleString()})`
      : `Iterated (kept cost ${Math.round(startCost).toLocaleString()})`
  );

  return { run: finalRun, improved, oldCost: startCost, newCost: bestCost };
}
