import { FrequencyType } from '../types/reporting';

export function parseTimeToMinutes(timeStr: string | null | undefined): { minutes: number; ok: boolean } {
  if (!timeStr) return { minutes: 0, ok: false };
  const trimmed = timeStr.trim();
  if (!trimmed) return { minutes: 0, ok: false };
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return { minutes: 0, ok: false };
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return { minutes: 0, ok: false };
  }
  return { minutes: hh * 60 + mm, ok: true };
}

export function minToText(m: number): string {
  const mod = ((Math.round(m) % 1440) + 1440) % 1440;
  const hh = Math.floor(mod / 60);
  const mm = mod % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function minToShortText(m: number): string {
  const mod = ((Math.round(m) % 1440) + 1440) % 1440;
  const hh = Math.floor(mod / 60);
  const mm = mod % 60;
  return `${hh}:${String(mm).padStart(2, '0')}`;
}

export function durationMinutes(startStr: string, finishedStr: string): number | null {
  const s = parseTimeToMinutes(startStr);
  const f = parseTimeToMinutes(finishedStr);
  if (!s.ok || !f.ok) return null;
  let diff = f.minutes - s.minutes;
  if (diff < 0) diff += 1440;
  return diff;
}

export function formatDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, deltaDays: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateISO(dt);
}

export function diffDaysISO(aISO: string, bISO: string): number {
  const a = parseISODate(aISO);
  const b = parseISODate(bISO);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.floor((utcA - utcB) / 86400000);
}

// 1 = Monday ... 7 = Sunday (matches VBA Weekday(d, vbMonday))
export function weekdayMon1(iso: string): number {
  const d = parseISODate(iso);
  const js = d.getDay(); // 0=Sun..6=Sat
  return js === 0 ? 7 : js;
}

export function engDateFull(iso: string): string {
  const d = parseISODate(iso);
  const dn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const mn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const wd = weekdayMon1(iso);
  return `${dn[wd - 1]}, ${mn[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
}

export function formatDisplayDate(iso: string): string {
  const d = parseISODate(iso);
  const dn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const wd = weekdayMon1(iso);
  return `${dn[wd - 1]}, ${String(d.getDate()).padStart(2, '0')}-${mn[d.getMonth()]}-${d.getFullYear()}`;
}

export function detectShiftAt(now: Date, dayStartMin: number, nightStartMin: number): { shiftDate: string; isNight: boolean } {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m >= dayStartMin && m < nightStartMin) {
    return { shiftDate: formatDateISO(now), isNight: false };
  }
  if (m >= nightStartMin) {
    return { shiftDate: formatDateISO(now), isNight: true };
  }
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return { shiftDate: formatDateISO(prev), isNight: true };
}

export function inShift(m: number, isNight: boolean, dayStart: number, nightStart: number): boolean {
  if (isNight) {
    return m > nightStart || m <= dayStart;
  }
  return m > dayStart && m <= nightStart;
}

export function shiftRel(m: number, isNight: boolean, dayStart: number): number {
  if (isNight && m <= dayStart) return m + 1440;
  return m;
}

export function effectiveStart(timeStr: string, isNight: boolean, dayStart: number, nightStart: number): number {
  const { minutes: m, ok } = parseTimeToMinutes(timeStr);
  if (isNight) {
    if (ok) {
      if (m >= nightStart) return m;
      if (m < dayStart) return m + 1440;
    }
    return nightStart;
  }
  if (ok && m >= dayStart && m < nightStart) return m;
  return dayStart;
}

export function effectiveEnd(timeStr: string, isNight: boolean, dayStart: number): number {
  const { minutes: m, ok } = parseTimeToMinutes(timeStr);
  if (!ok) return 0;
  if (isNight && m <= dayStart) return m + 1440;
  return m;
}

export function matchesWeekday(det: string, wd: number): boolean {
  const groups: Record<number, string[]> = {
    1: ['monday', 'mon', 'senin'],
    2: ['tuesday', 'tue', 'selasa'],
    3: ['wednesday', 'wed', 'rabu'],
    4: ['thursday', 'thu', 'kamis'],
    5: ['friday', 'fri', 'jumat', "jum'at"],
    6: ['saturday', 'sat', 'sabtu'],
    7: ['sunday', 'sun', 'minggu'],
  };
  const list = groups[wd] || groups[7];
  return list.some((kw) => det.includes(kw));
}

export function hasAnyWeekday(det: string): boolean {
  for (let w = 1; w <= 7; w += 1) {
    if (matchesWeekday(det, w)) return true;
  }
  return false;
}

function weekdayOfText(t: string): number {
  for (let w = 1; w <= 7; w += 1) {
    if (matchesWeekday(t, w)) return w;
  }
  return 0;
}

function dayRangeStatus(det: string, wd: number): number {
  let t = det.replace(/ to /g, '-').replace(/sampai/g, '-').replace(/s\/d/g, '-');
  if (!t.includes('-')) return -1;
  const parts = t.split('-');
  if (parts.length !== 2) return -1;
  const a = weekdayOfText(parts[0]);
  const b = weekdayOfText(parts[1]);
  if (a === 0 || b === 0) return -1;
  if (a <= b) {
    return wd >= a && wd <= b ? 1 : 0;
  }
  return wd >= a || wd <= b ? 1 : 0;
}

export function getBiweeklyLabel(dateISO: string, biweeklyRefISO: string): 'Week A' | 'Week B' {
  const diff = diffDaysISO(dateISO, biweeklyRefISO);
  const wkIdx = Math.floor(diff / 7);
  const isWeekA = ((wkIdx % 2) + 2) % 2 === 0;
  return isWeekA ? 'Week A' : 'Week B';
}

export function reportDueStatus(
  freq: FrequencyType | string,
  detail: string,
  dateISO: string,
  biweeklyRefISO: string
): 1 | 0 | -1 {
  const f = freq.trim().toUpperCase();
  const det = detail.trim().toLowerCase();
  const wd = weekdayMon1(dateISO);
  const rng = dayRangeStatus(det, wd);

  if (f === 'DAILY') {
    if (rng >= 0) return rng as 1 | 0;
    if (det.includes('weekday')) return wd <= 5 ? 1 : 0;
    if (det.includes('weekend')) return wd >= 6 ? 1 : 0;
    if (hasAnyWeekday(det)) return matchesWeekday(det, wd) ? 1 : 0;
    return 1;
  }

  if (f === 'WEEKLY') {
    if (rng >= 0) return rng as 1 | 0;
    if (det.includes('every day') || det.includes('daily')) return 1;
    if (!hasAnyWeekday(det)) return -1;
    return matchesWeekday(det, wd) ? 1 : 0;
  }

  if (f === 'BIWEEKLY') {
    const dn = det.replace(/ /g, '').replace(/-/g, '');
    const hasA = dn.includes('weeka');
    const hasB = dn.includes('weekb');
    if (hasA === hasB) return -1;
    const isWeekA = getBiweeklyLabel(dateISO, biweeklyRefISO) === 'Week A';
    if (isWeekA !== hasA) return 0;
    if (rng >= 0) return rng as 1 | 0;
    if (hasAnyWeekday(det)) return matchesWeekday(det, wd) ? 1 : 0;
    const refWd = weekdayMon1(biweeklyRefISO);
    return wd === refWd ? 1 : 0;
  }

  return -1;
}
