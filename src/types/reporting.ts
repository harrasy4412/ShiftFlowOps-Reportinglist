export type FrequencyType = 'Daily' | 'Weekly' | 'Biweekly';
export type HistoryReportType = FrequencyType | 'Others' | '';
export type RoleType = 'SHIFT' | 'OD' | 'HYBRID' | 'MIDDAY' | 'SPECIAL';
export type ShiftSelection = 'Auto' | 'Day' | 'Night';
export type HistoryStatus = 'Done' | 'Unable';
export type ConnectionQuality = 'Poor' | 'Fair' | 'Good';
export type AssignmentType = 'AUTO' | 'MANUAL' | 'FIXED';
export type WarningSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type WarningCategory = 'CAPACITY' | 'DEADLINE' | 'ROLE' | 'DATA' | 'STAFF';

export interface MasterReport {
  id: string;
  site: string;
  radar: string;
  reportName: string;
  frequency: FrequencyType;
  scheduleDetail: string;
  deadline: string; // HH:MM
  load: number;
  preferredRole: string; // OD, Shift, Hybrid, Midday, or Position Code
  rolePriority: number | null; // null = default 1
  assignTo: string; // Position code for FIXED assignment
  remark: string;
  additionalNote: string;
  active: boolean;
}

export interface PersonnelPosition {
  code: string;
  positionName: string;
  group: string;
  type: RoleType;
  maxLoadOverride: number | null; // null = formula GetRoleMax([@Type], Load_Scale)
  active: boolean;
  startTime: string; // HH:MM or ''
  maxEndTime: string; // HH:MM or ''
  loadBias: number;
}

export interface RosterEntry {
  code: string;
  dayName: string;
  nightName: string;
}

export interface HistoryEntry {
  uid: string;
  date: string; // YYYY-MM-DD
  shift: 'Day' | 'Night';
  position: string;
  site: string;
  sensor: string;
  start: string; // HH:MM
  finished: string; // HH:MM
  timeOverrideMin: number | null; // null = auto (Finished - Start)
  emailSent: string; // HH:MM
  reportType: HistoryReportType;
  status: HistoryStatus;
  eventTrend: 1 | 2 | 3 | 4;
  connection: ConnectionQuality;
  difficulty: 1 | 2 | 3;
  remark: string;
}

export type RadarCategory = 'FX' | 'Omni' | 'SARX' | 'XT';
export type RemarkCategory = 'DQP' | 'No DQP Check';

export interface MatrixSettings {
  windowDays: number;
  windowEnd: string; // YYYY-MM-DD or '' (latest history date)
  weekWeight: number; // 0..1
  minRecords: number;
  loadFloor: number;
  hardPercentile: number; // 0..1
  weights: {
    radar: number; // W_R
    time: number; // W_T
    remark: number; // W_M
  };
  maps: {
    radar: Record<RadarCategory, number>;
    remark: Record<RemarkCategory, number>;
  };
}

export interface MatrixRow {
  no: number;
  reportId: string;
  site: string;
  sensor: string;
  radarCategory: RadarCategory;
  remarkCategory: RemarkCategory;
  type: FrequencyType;
  active: boolean;
  manualLoad: number;
  nAll: number;
  nWeek: number;
  timeWeek: number | null;
  timeAll: number | null;
  timeBlend: number | null;
  timeVsBase: number | null;
  radarScore: number;
  timeScore: number | null;
  remarkScore: number;
  rawScore: number | null;
  loadPct: number | null;
  histLoad: number | null;
  eligible: boolean;
  pairNew: number;
  pairOld: number;
  appliedLoad: number;
  hardFlag: boolean;
  hardScore: number | null;
  source: 'History' | 'Manual x scale' | 'Manual';
  rank: number | null;
}

export interface MatrixSummary {
  windowStart: string;
  windowEndCalc: string;
  loadScaleRaw: number;
  loadScaleApplied: number;
  rows: MatrixRow[];
  byReportId: Record<string, MatrixRow>;
}

export interface SystemSettings {
  SHIFT_MAX_LOAD: number;
  OD_MAX_LOAD: number;
  HYBRID_MAX_LOAD: number;
  MIDDAY_MAX_LOAD: number;
  DAY_START_TIME: string; // HH:MM
  NIGHT_START_TIME: string; // HH:MM
  BIWEEKLY_REFERENCE_DATE: string; // YYYY-MM-DD
  ROLE_PENALTY: number;
  MINUTES_PER_LOAD: number;
  DEADLINE_WINDOW_MIN: number;
  W_TOTAL: number;
  W_DEADLINE: number;
  W_COUNT: number;
  CONT_PENALTY: number;
  CAP_PENALTY: number;
  DEADLINE_PENALTY: number;
  REBALANCE_MAX_PASSES: number;
  WARN_UTIL_PCT: number;
  CONC_WARN_LOAD: number;
  DS_EARLY_CUTOFF_1: string; // HH:MM (Dayshift cutoff 1)
  DS_EARLY_CUTOFF_2: string; // HH:MM (Dayshift cutoff 2)
  NS_EARLY_CUTOFF_1: string; // HH:MM (Nightshift cutoff 1)
  NS_EARLY_CUTOFF_2: string; // HH:MM (Nightshift cutoff 2)
  MIN_GAP_MIN: number;
  GAP_PENALTY: number;
  END_PENALTY: number;
  REOPT_PASSES: number;
  LOAD_MODE: 'History' | 'Manual';
  W_HARD: number;
  HARD_PREF_TYPE: string; // '' | 'SHIFT' | 'OD' | 'HYBRID' | 'MIDDAY'
  HARD_PREF_WEIGHT: number;
}

export interface WorkingPerson {
  index: number;
  code: string;
  displayName: string; // PName (may include "(CODE)" if duplicated)
  rawName: string; // Person name from roster
  positionName: string;
  group: string;
  role: RoleType;
  maxLoad: number;
  startMin: number;
  endMin: number; // 0 = no limit
  loadBias: number;
}

export interface PoolReport {
  index: number;
  id: string;
  site: string;
  radar: string;
  reportName: string;
  frequency: FrequencyType;
  deadlineMin: number; // relative to shift (night after-midnight is +1440)
  loadVal: number;
  prefTxt: string;
  prefRole: string;
  prefWeight: number;
  fixedTo: string;
  remark: string;
  additionalNote: string;
  hardScore: number;
  isHard: boolean;
}

export interface WarningItem {
  id: number;
  category: WarningCategory;
  severity: WarningSeverity;
  message: string;
  isStatic?: boolean;
}

export interface AssignmentRecord {
  reportId: string;
  personCode: string; // '' if unassigned
  personName: string;
  type: AssignmentType;
  score: number;
  doneMin: number;
  lateMin: number;
  rowStatus: string;
}

export interface RoleSummaryRow {
  role: 'SHIFT' | 'OD' | 'HYBRID' | 'MIDDAY';
  people: number;
  capacity: number;
  assignedLoad: number;
  utilization: number;
  status: 'OK' | 'WARNING' | 'CRITICAL' | 'N/A';
}

export interface PersonWorkloadRow {
  code: string;
  displayName: string;
  rawName: string;
  positionName: string;
  group: string;
  role: RoleType;
  maxLoad: number;
  assignedLoad: number;
  utilization: number;
  early1Load: number;
  early2Load: number;
  reportCount: number;
  lastDoneMin: number;
  status: 'OK' | 'WARNING' | 'CRITICAL';
}

export interface GeneratedRun {
  generatedAt: string;
  shiftDate: string; // YYYY-MM-DD
  isNight: boolean;
  shiftTitle: 'Dayshift' | 'Nightshift';
  loadMode: 'History' | 'Manual';
  loadScale: number;
  effectiveMinPerLoad: number;
  cutoff1Min: number;
  cutoff2Min: number;
  totalObjective: number;
  reports: PoolReport[];
  personnel: WorkingPerson[];
  assignments: Record<string, AssignmentRecord>; // keyed by reportId
  warnings: WarningItem[];
  staticWarnings: WarningItem[];
  roleSummary: RoleSummaryRow[];
  personWorkloads: PersonWorkloadRow[];
  totalReports: number;
  totalLoad: number;
  highestLoad: { value: number; name: string };
  lowestLoad: { value: number; name: string };
  averageLoad: number;
  deadlineWarnCount: number;
  capacityWarnCount: number;
  nonPrefCount: number;
  overallStatus: 'OK' | 'WARNING' | 'CRITICAL';
  statusLine: string;
}

export type QueueWorkStatus = 'Not Started' | 'In Progress' | 'Done' | 'Unable';

export const OBSERVED_TREND_OPTIONS = [
  'Failure Pattern',
  'Slip Pattern',
  'Material Detachment',
  'Rapid Movement',
  'Linear',
  'Progressive',
  'Regressive',
  'No Significant',
] as const;

export type ObservedTrendType = (typeof OBSERVED_TREND_OPTIONS)[number];

export const UNABLE_REASON_OPTIONS = [
  'Link Down',
  'Lost connection',
  'Insufficient Data',
  'Other',
] as const;

export type UnableReasonType = (typeof UNABLE_REASON_OPTIONS)[number];

const OBSERVED_TREND_SET = new Set<string>(OBSERVED_TREND_OPTIONS);

export function normalizeObservedTrends(value: unknown): ObservedTrendType[] {
  if (Array.isArray(value)) {
    const seen = new Set<ObservedTrendType>();
    const out: ObservedTrendType[] = [];
    for (const item of value) {
      if (typeof item === 'string' && OBSERVED_TREND_SET.has(item)) {
        const typed = item as ObservedTrendType;
        if (!seen.has(typed)) {
          seen.add(typed);
          out.push(typed);
        }
      }
    }
    return out;
  }
  if (typeof value === 'string' && value.trim()) {
    if (OBSERVED_TREND_SET.has(value.trim())) {
      return [value.trim() as ObservedTrendType];
    }
    const parts = value
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is ObservedTrendType => OBSERVED_TREND_SET.has(s));
    return Array.from(new Set(parts));
  }
  return [];
}

export interface ReportQueueEntry {
  reportId: string;
  status: QueueWorkStatus;
  shiftOverride?: 'Day' | 'Night' | '';
  startTime: string; // HH:MM edited manually by PIC
  endTime: string; // HH:MM edited manually by PIC
  done: boolean;
  observedTrend: ObservedTrendType[];
  unableReason: string;
  sentTime: string; // HH:MM edited manually by PIC
  updatedAt?: string;
}

export interface SiteEmailConfig {
  site: string;
  sensor: string; // '' = all sensors on site
  language: 'English' | 'Indonesia' | 'Chinese';
  to: string;
  cc: string;
}

export type TabView =
  | 'daily-input'
  | 'final-list'
  | 'report-queue'
  | 'outlook-mail'
  | 'dashboard'
  | 'pool-trace'
  | 'master'
  | 'personnel'
  | 'history'
  | 'matrix'
  | 'settings'
  | 'tutorial';
