import React, { useMemo, useState } from 'react';
import {
  Download,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { resolveInputShiftAndDate } from '../engine/scheduler';
import {
  detectShiftAt,
  formatDisplayDate,
  getBiweeklyLabel,
  parseTimeToMinutes,
} from '../engine/timeUtils';
import {
  GeneratedRun,
  MatrixSummary,
  PersonnelPosition,
  RosterEntry,
  ShiftSelection,
  SystemSettings,
} from '../types/reporting';

interface DailyInputViewProps {
  manualDate: string;
  shiftSelection: ShiftSelection;
  roster: RosterEntry[];
  personnel: PersonnelPosition[];
  settings: SystemSettings;
  matrixSummary: MatrixSummary;
  lastRun: GeneratedRun | null;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: ShiftSelection) => void;
  onUpdateRoster: (roster: RosterEntry[]) => void;
  onGenerate: () => void;
  onRecalculate: () => void;
  onIterateAgain: () => void;
  onResetAuto: () => void;
  onClearToday: () => void;
  onRefreshRoster: () => void;
  onExportExcel: () => void;
}

export const DailyInputView: React.FC<DailyInputViewProps> = ({
  manualDate,
  shiftSelection,
  roster,
  personnel,
  settings,
  matrixSummary,
  lastRun,
  onChangeDate,
  onChangeShift,
  onUpdateRoster,
  onGenerate,
  onRecalculate,
  onIterateAgain,
  onResetAuto,
  onClearToday,
  onRefreshRoster,
  onExportExcel,
}) => {
  const [search, setSearch] = useState('');

  const personnelMap = useMemo(() => {
    const m = new Map<string, PersonnelPosition>();
    personnel.forEach((p) => m.set(p.code.toUpperCase(), p));
    return m;
  }, [personnel]);

  const dayStartMin = parseTimeToMinutes(settings.DAY_START_TIME).ok
    ? parseTimeToMinutes(settings.DAY_START_TIME).minutes
    : 360;
  const nightStartMin = parseTimeToMinutes(settings.NIGHT_START_TIME).ok
    ? parseTimeToMinutes(settings.NIGHT_START_TIME).minutes
    : 1080;

  const detectedNow = detectShiftAt(new Date(), dayStartMin, nightStartMin);
  const resolvedTarget = resolveInputShiftAndDate(manualDate, shiftSelection, settings);
  const biweeklyWeek = getBiweeklyLabel(resolvedTarget.shiftDate, settings.BIWEEKLY_REFERENCE_DATE);

  const isOff = (v: string) => {
    const s = v.trim().toLowerCase();
    return s === '' || s === 'off' || s === 'no' || s === '-' || s === 'n/a' || s === 'libur' || s === 'x';
  };

  const dayActiveCount = roster.filter((r) => !isOff(r.dayName)).length;
  const nightActiveCount = roster.filter((r) => !isOff(r.nightName)).length;

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter((r) => {
      const pos = personnelMap.get(r.code.toUpperCase());
      return (
        r.code.toLowerCase().includes(q) ||
        r.dayName.toLowerCase().includes(q) ||
        r.nightName.toLowerCase().includes(q) ||
        (pos?.positionName.toLowerCase().includes(q) ?? false) ||
        (pos?.type.toLowerCase().includes(q) ?? false)
      );
    });
  }, [roster, search, personnelMap]);

  const handleRosterCell = (code: string, field: 'dayName' | 'nightName', value: string) => {
    onUpdateRoster(
      roster.map((item) => (item.code === code ? { ...item, [field]: value } : item))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daily Input & Shift Roster
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure target date, shift mode, and personnel names on duty before generating assignments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Target: {resolvedTarget.isNight ? 'Nightshift' : 'Dayshift'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{formatDisplayDate(resolvedTarget.shiftDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{biweeklyWeek}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Control Column */}
        <div className="space-y-5 lg:col-span-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Shift & Schedule Parameters</h2>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="daily-date-input" className="block text-xs font-medium text-slate-700">
                  Date (leave blank for automatic)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="daily-date-input"
                    type="date"
                    value={manualDate}
                    onChange={(e) => onChangeDate(e.target.value)}
                    className="font-mono-num w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                  {manualDate && (
                    <button
                      type="button"
                      onClick={() => onChangeDate('')}
                      className="whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">Shift Selection</span>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
                  {(['Auto', 'Day', 'Night'] as ShiftSelection[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onChangeShift(opt)}
                      className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                        shiftSelection === opt
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-200 pt-3 text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Detected clock shift</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {detectedNow.isNight ? 'NIGHTSHIFT' : 'DAYSHIFT'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Biweekly cycle</span>
                  <span className="font-semibold text-slate-900">{biweeklyWeek}</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Load mode & scale</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {settings.LOAD_MODE} ({matrixSummary.loadScaleApplied.toFixed(3)}×)
                  </span>
                </div>
                {lastRun && (
                  <div className="py-2">
                    <span className="block text-slate-500">Last run status</span>
                    <span className="mt-0.5 block font-mono-num text-xs text-slate-800">
                      {lastRun.statusLine}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Automation Actions</h2>
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={onGenerate}
                className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] transition-colors"
              >
                <Play className="h-4 w-4" />
                Generate Reporting List
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRecalculate}
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Recalculate
                </button>
                <button
                  type="button"
                  onClick={onIterateAgain}
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Iterate Again
                </button>
              </div>

              <button
                type="button"
                onClick={onResetAuto}
                className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Auto Assignment
              </button>

              <button
                type="button"
                onClick={onExportExcel}
                className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export to Excel (.xlsx)
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClearToday}
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Today
                </button>
                <button
                  type="button"
                  onClick={onRefreshRoster}
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Roster
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Roster Column */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Shift Duty Roster
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                <span className="font-mono-num">{dayActiveCount}</span> Day active ·{' '}
                <span className="font-mono-num">{nightActiveCount}</span> Night active · Leave blank or type &quot;off&quot; if not on duty
              </p>
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter code, position, or PIC..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none sm:w-56"
            />
          </div>

          <TopScrollContainer>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Position</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Day PIC</th>
                  <th className="px-4 py-2.5">Night PIC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRoster.map((row) => {
                  const pos = personnelMap.get(row.code.toUpperCase());
                  const inactivePos = pos && !pos.active;
                  return (
                    <tr
                      key={row.code}
                      className={`hover:bg-slate-50/80 ${inactivePos ? 'opacity-60' : ''}`}
                    >
                      <td className="font-mono-num px-4 py-2 text-xs font-semibold text-slate-900">
                        {row.code}
                      </td>
                      <td className="px-4 py-2 text-xs text-slate-700">
                        {pos?.positionName || 'Unknown Position'}
                        {inactivePos && (
                          <span className="ml-2 text-slate-400">(Inactive)</span>
                        )}
                      </td>
                      <td className="font-mono-num px-4 py-2 text-xs text-slate-600">
                        {pos?.type || '-'}
                      </td>
                      <td className="px-4 py-1.5">
                        <input
                          type="text"
                          value={row.dayName}
                          onChange={(e) => handleRosterCell(row.code, 'dayName', e.target.value)}
                          placeholder="Off"
                          aria-label={`${row.code} Day PIC`}
                          className="w-full min-w-[110px] rounded border border-slate-200 bg-amber-50/40 px-2.5 py-1 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-1.5">
                        <input
                          type="text"
                          value={row.nightName}
                          onChange={(e) => handleRosterCell(row.code, 'nightName', e.target.value)}
                          placeholder="Off"
                          aria-label={`${row.code} Night PIC`}
                          className="w-full min-w-[110px] rounded border border-slate-200 bg-amber-50/40 px-2.5 py-1 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
                {filteredRoster.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No roster positions match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </TopScrollContainer>
        </div>
      </div>
    </div>
  );
};
