import {
  ConnectionQuality,
  FrequencyType,
  HistoryEntry,
  HistoryReportType,
  HistoryStatus,
  MasterReport,
} from '../types/reporting';
import { minToText } from './timeUtils';

export function parseTsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // Ignore CR in CRLF
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function normalizeDateDDMMYYYY(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  const dayNum = Number(dd);
  const monNum = Number(mm);
  if (monNum < 1 || monNum > 12 || dayNum < 1 || dayNum > 31) return '';
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeTimeHHMM(raw: string): string {
  const t = raw.trim();
  if (!t) return '';

  // Handle Excel numeric date-time serial (around 20000..100000) or time fraction (0..1)
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(t)) {
    const num = Number(t);
    if (!Number.isFinite(num)) return '';
    if (num >= 0 && num < 1) {
      return minToText(Math.round(num * 1440));
    }
    if (num >= 20000 && num <= 100000) {
      const frac = num - Math.floor(num);
      return minToText(Math.round(frac * 1440));
    }
    return '';
  }

  // Strip leading date prefix (DD/MM/YYYY or YYYY-MM-DD) if present
  const stripped = t.replace(/^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\s+/, '').trim();
  const match = stripped.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return '';

  let hh = Number(match[1]);
  const mm = Number(match[2]);
  const ampm = match[4]?.toUpperCase();

  if (mm < 0 || mm > 59) return '';
  if (ampm) {
    if (hh < 1 || hh > 12) return '';
    if (ampm === 'PM' && hh < 12) hh += 12;
    if (ampm === 'AM' && hh === 12) hh = 0;
  } else if (hh < 0 || hh > 23) {
    return '';
  }

  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseFrequency(raw: string): FrequencyType {
  const v = raw.trim().toLowerCase();
  if (v === 'weekly') return 'Weekly';
  if (v === 'biweekly') return 'Biweekly';
  return 'Daily';
}

function parseHistoryReportType(raw: string): HistoryReportType {
  const v = raw.trim().toLowerCase();
  if (v === 'daily') return 'Daily';
  if (v === 'weekly') return 'Weekly';
  if (v === 'biweekly') return 'Biweekly';
  if (v === 'others' || v === 'other') return 'Others';
  return '';
}

function parseHistoryStatus(raw: string): HistoryStatus {
  return raw.trim().toLowerCase() === 'unable' ? 'Unable' : 'Done';
}

function parseConnection(raw: string): ConnectionQuality {
  const v = raw.trim().toLowerCase();
  if (v === 'poor') return 'Poor';
  if (v === 'fair') return 'Fair';
  return 'Good';
}

function parseTrend(raw: string): 1 | 2 | 3 | 4 {
  const n = parseInt(raw.trim(), 10);
  if (n === 2 || n === 3 || n === 4) return n;
  return 1;
}

function parseDifficulty(raw: string): 1 | 2 | 3 {
  const n = parseInt(raw.trim(), 10);
  if (n === 1 || n === 3) return n;
  return 2;
}

export function parseMasterReportTsv(raw: string): {
  reports: MasterReport[];
  skipped: number;
} {
  const rows = parseTsvRows(raw);
  const reports: MasterReport[] = [];
  let skipped = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const id = (r[0] || '').trim();
    if (!id) continue;
    if (i === 0 && id.toLowerCase().replace(/\s+/g, '_') === 'report_id') {
      continue;
    }

    const site = collapseSpaces(r[1] || '');
    const radar = collapseSpaces(r[2] || '');
    if (!site && !radar) {
      skipped += 1;
      continue;
    }

    const loadParsed = Number.parseFloat((r[7] || '').trim());
    const prioStr = (r[9] || '').trim();
    const prioParsed = prioStr === '' ? NaN : Number.parseFloat(prioStr);
    const activeRaw = (r[13] || '').trim().toLowerCase();

    const assignToRaw = collapseSpaces(r[10] || '');
    const assignTo = assignToRaw.toUpperCase() === 'AUTO' ? '' : assignToRaw;

    reports.push({
      id,
      site,
      radar,
      reportName: collapseSpaces(r[3] || '') || 'Daily Report',
      frequency: parseFrequency(r[4] || ''),
      scheduleDetail: collapseSpaces(r[5] || '') || 'Every Day',
      deadline: normalizeTimeHHMM(r[6] || '') || '00:00',
      load: Number.isFinite(loadParsed) ? loadParsed : 1,
      preferredRole: collapseSpaces(r[8] || ''),
      rolePriority: Number.isFinite(prioParsed) ? prioParsed : null,
      assignTo,
      remark: collapseSpaces(r[11] || ''),
      additionalNote: collapseSpaces(r[12] || ''),
      active: activeRaw === 'yes' || activeRaw === 'true' || activeRaw === '1',
    });
  }

  return { reports, skipped };
}

export function parseHistoryTsv(
  raw: string,
  uidPrefix = 'H'
): {
  entries: HistoryEntry[];
  skipped: number;
} {
  const rows = parseTsvRows(raw);
  const entries: HistoryEntry[] = [];
  let skipped = 0;

  let colMap: Record<string, number> | null = null;
  let startIdx = 0;

  if (rows.length > 0) {
    const hdr = rows[0].map((c) => c.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'));
    const hasDate = hdr.includes('date');
    const hasSiteOrSensor = hdr.includes('site') || hdr.includes('sensor') || hdr.includes('radar');
    if (hasDate && hasSiteOrSensor) {
      colMap = {};
      hdr.forEach((name, idx) => {
        if (name && colMap![name] === undefined) {
          colMap![name] = idx;
        }
      });
      startIdx = 1;
    }
  }

  const pick = (r: string[], keys: string[], fallbackPos: number): string => {
    if (colMap) {
      for (const k of keys) {
        const idx = colMap[k];
        if (idx !== undefined) return r[idx] || '';
      }
      return '';
    }
    return r[fallbackPos] || '';
  };

  for (let i = startIdx; i < rows.length; i += 1) {
    const r = rows[i];
    const first = pick(r, ['date'], 0).trim();
    if (!first) continue;
    if (first.toLowerCase() === 'date') continue;

    const date = normalizeDateDDMMYYYY(first);
    const site = collapseSpaces(pick(r, ['site'], 3));
    const sensor = collapseSpaces(pick(r, ['sensor', 'radar'], 4));
    if (!date || (!site && !sensor)) {
      skipped += 1;
      continue;
    }

    const shiftRaw = pick(r, ['shift'], 1).trim().toLowerCase();
    const shift: 'Day' | 'Night' = shiftRaw === 'night' ? 'Night' : 'Day';
    const overrideStr = pick(
      r,
      ['time_of_creation_min', 'time_min', 'time', 'min', 'duration_min'],
      7
    ).trim();
    const overrideNum = overrideStr === '' ? NaN : Number.parseFloat(overrideStr);

    entries.push({
      uid: `${uidPrefix}-${String(entries.length + 1).padStart(5, '0')}`,
      date,
      shift,
      position: collapseSpaces(pick(r, ['position', 'pos'], 2)),
      site,
      sensor,
      start: normalizeTimeHHMM(pick(r, ['start'], 5)),
      finished: normalizeTimeHHMM(pick(r, ['finished', 'end'], 6)),
      timeOverrideMin:
        Number.isFinite(overrideNum) && overrideNum >= 0 ? overrideNum : null,
      emailSent: normalizeTimeHHMM(pick(r, ['email_sent', 'sent'], 8)),
      reportType: parseHistoryReportType(pick(r, ['report_type', 'type', 'freq'], 9)),
      status: parseHistoryStatus(pick(r, ['status'], 10)),
      eventTrend: parseTrend(pick(r, ['event_trend', 'tarp'], 11)),
      connection: parseConnection(pick(r, ['connection', 'conn'], 12)),
      difficulty: parseDifficulty(pick(r, ['difficulty', 'diff'], 13)),
      remark: collapseSpaces(pick(r, ['remark'], 14)),
    });
  }

  return { entries, skipped };
}
