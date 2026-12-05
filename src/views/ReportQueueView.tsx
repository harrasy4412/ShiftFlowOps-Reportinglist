import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  Play,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { exportPicHandoverToExcel } from '../engine/excelExport';
import { durationMinutes, formatDisplayDate, minToText, parseTimeToMinutes } from '../engine/timeUtils';
import {
  GeneratedRun,
  OBSERVED_TREND_OPTIONS,
  ObservedTrendType,
  PoolReport,
  QueueWorkStatus,
  ReportQueueEntry,
  UNABLE_REASON_OPTIONS,
  WorkingPerson,
  normalizeObservedTrends,
} from '../types/reporting';

const PRESET_UNABLE_REASONS = new Set<string>([
  'Link Down',
  'Lost connection',
  'Insufficient Data',
]);

interface ReportQueueViewProps {
  run: GeneratedRun | null;
  queue: Record<string, ReportQueueEntry>;
  dayStartTime: string;
  onUpdateEntry: (reportId: string, patch: Partial<ReportQueueEntry>) => void;
  onSelectQueueShift: (date: string, shift: 'Day' | 'Night', forceRegenerate?: boolean) => void;
  onResetQueue: () => void;
  onSyncToHistory: () => void;
  onGenerate: () => void;
  onNotify?: (tone: 'info' | 'success' | 'warning', message: string) => void;
}

interface PicHandoverGroup {
  person: WorkingPerson;
  reports: PoolReport[];
  assignedLoad: number;
  doneCount: number;
  unableCount: number;
  completedCount: number;
  totalCount: number;
  isReady: boolean;
}

type StatusFilter = 'ALL' | QueueWorkStatus;
type QueueSort = 'DEADLINE' | 'PIC' | 'STATUS' | 'ID';

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getStatusSelectClass(status: QueueWorkStatus): string {
  if (status === 'Done') {
    return 'border-emerald-300 bg-emerald-50/70 text-emerald-800 font-semibold';
  }
  if (status === 'Unable') {
    return 'border-red-300 bg-red-50/80 text-red-800 font-semibold';
  }
  if (status === 'In Progress') {
    return 'border-sky-300 bg-sky-50/80 text-[#0F4C81] font-semibold';
  }
  return 'border-slate-300 bg-white text-slate-700 font-medium';
}

function getTrendSelectClass(trends: ObservedTrendType[]): string {
  if (trends.length === 0) return 'border-slate-200 bg-white text-slate-600';
  if (
    trends.some(
      (trend) =>
        trend === 'Failure Pattern' ||
        trend === 'Slip Pattern' ||
        trend === 'Rapid Movement' ||
        trend === 'Material Detachment'
    )
  ) {
    return 'border-red-300 bg-red-50/60 text-red-900 font-semibold';
  }
  if (trends.includes('Progressive')) {
    return 'border-amber-300 bg-amber-50/70 text-amber-900 font-semibold';
  }
  if (trends.includes('Linear') || trends.includes('Regressive')) {
    return 'border-sky-300 bg-sky-50/70 text-[#0F4C81] font-medium';
  }
  return 'border-emerald-300 bg-emerald-50/60 text-emerald-900 font-medium';
}

function getTrendDotColor(trend: ObservedTrendType): string {
  if (
    trend === 'Failure Pattern' ||
    trend === 'Slip Pattern' ||
    trend === 'Rapid Movement' ||
    trend === 'Material Detachment'
  ) {
    return 'bg-red-600';
  }
  if (trend === 'Progressive') return 'bg-amber-500';
  if (trend === 'Linear' || trend === 'Regressive') return 'bg-[#0F4C81]';
  return 'bg-emerald-600';
}

interface ObservedTrendPickerProps {
  reportId: string;
  selected: ObservedTrendType[];
  disabled: boolean;
  onChange: (next: ObservedTrendType[]) => void;
}

const ObservedTrendPicker: React.FC<ObservedTrendPickerProps> = ({
  reportId,
  selected,
  disabled,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 224,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleViewportChange = () => setOpen(false);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuHeight = 290;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight && rect.top > menuHeight
          ? Math.max(8, rect.top - menuHeight - 4)
          : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 4);
      const width = Math.max(220, rect.width);
      const left = Math.min(rect.left, window.innerWidth - width - 12);
      setCoords({ top, left, width });
    }
    setOpen((prev) => !prev);
  };

  const toggleOption = (option: ObservedTrendType) => {
    if (selected.includes(option)) {
      onChange(selected.filter((item) => item !== option));
    } else {
      onChange([...selected, option]);
    }
  };

  const summaryLabel =
    selected.length === 0
      ? '-- Select Trends --'
      : selected.length === 1
      ? selected[0]
      : `${selected[0]} (+${selected.length - 1})`;

  return (
    <div className="w-[192px]">
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Observed trend for ${reportId}`}
        title={selected.length > 0 ? selected.join(', ') : 'Select one or more observed trends'}
        className={`flex w-full items-center justify-between gap-1.5 rounded border px-2 py-1 text-left text-xs focus:border-[#0F4C81] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${getTrendSelectClass(
          selected
        )}`}
      >
        <span className="truncate">{summaryLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
      </button>

      {selected.length > 1 && (
        <div className="mt-1 whitespace-normal text-[11px] leading-tight text-slate-600">
          {selected.join(', ')}
        </div>
      )}

      {open && !disabled && (
        <div
          ref={menuRef}
          style={{ top: coords.top, left: coords.left, width: coords.width }}
          className="fixed z-50 rounded-md border border-slate-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-600">
            <span>Observed Trends ({selected.length})</span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="font-medium text-[#0F4C81] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {OBSERVED_TREND_OPTIONS.map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label
                  key={opt}
                  className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors ${
                    checked ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOption(opt)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                  />
                  <span className={`h-2 w-2 shrink-0 rounded-full ${getTrendDotColor(opt)}`} />
                  <span className="truncate">{opt}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

function formatDurationLabel(startTime: string, endTime: string): string | null {
  if (!startTime || !endTime) return null;
  const mins = durationMinutes(startTime, endTime);
  if (mins === null) return null;
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

function formatSentDiff(
  sentTime: string,
  deadlineMin: number,
  isNight: boolean,
  dayStartMin: number
): {
  label: string;
  late: boolean;
} | null {
  if (!sentTime) return null;
  const parsed = parseTimeToMinutes(sentTime);
  if (!parsed.ok) return null;
  let sentRel = parsed.minutes;
  if (isNight && sentRel <= dayStartMin) {
    sentRel += 1440;
  }
  const diff = sentRel - deadlineMin;
  if (diff > 0) {
    return { label: `+${diff}m late`, late: true };
  }
  if (diff === 0) {
    return { label: 'On time', late: false };
  }
  return { label: `${Math.abs(diff)}m early`, late: false };
}

export const ReportQueueView: React.FC<ReportQueueViewProps> = ({
  run,
  queue,
  dayStartTime,
  onUpdateEntry,
  onSelectQueueShift,
  onResetQueue,
  onSyncToHistory,
  onGenerate,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [picFilter, setPicFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<QueueSort>('DEADLINE');
  const [search, setSearch] = useState('');
  const [draftDate, setDraftDate] = useState<string>(
    run?.shiftDate || new Date().toISOString().slice(0, 10)
  );
  const [draftShift, setDraftShift] = useState<'Day' | 'Night'>(
    run?.isNight ? 'Night' : 'Day'
  );

  useEffect(() => {
    if (run) {
      setDraftDate(run.shiftDate);
      setDraftShift(run.isNight ? 'Night' : 'Day');
    }
  }, [run]);

  const items = useMemo(() => {
    if (!run) return [];
    const personByCode = new Map(run.personnel.map((p) => [p.code, p]));
    return run.reports.map((report) => {
      const asg = run.assignments[report.id];
      const person = asg?.personCode ? personByCode.get(asg.personCode) || null : null;
      const rawEntry = queue[report.id];
      const entry: ReportQueueEntry = rawEntry
        ? {
            ...rawEntry,
            observedTrend: normalizeObservedTrends(rawEntry.observedTrend),
          }
        : {
            reportId: report.id,
            status: 'Not Started',
            shiftOverride: '',
            startTime: '',
            endTime: '',
            done: false,
            observedTrend: [],
            unableReason: '',
            sentTime: '',
          };
      return { report, asg, person, entry };
    });
  }, [run, queue]);

  const counts = useMemo(() => {
    let notStarted = 0;
    let inProgress = 0;
    let done = 0;
    let unable = 0;
    let sent = 0;
    let totalDurMin = 0;
    let durSamples = 0;
    const activePics = new Set<string>();

    for (const { person, entry } of items) {
      if (entry.status === 'Done' || entry.done) {
        done += 1;
      } else if (entry.status === 'Unable') {
        unable += 1;
      } else if (entry.status === 'In Progress') {
        inProgress += 1;
        if (person?.displayName) activePics.add(person.displayName);
      } else {
        notStarted += 1;
      }
      if (entry.sentTime.trim()) {
        sent += 1;
      }
      if (entry.startTime && entry.endTime) {
        const d = durationMinutes(entry.startTime, entry.endTime);
        if (d !== null) {
          totalDurMin += d;
          durSamples += 1;
        }
      }
    }

    return {
      total: items.length,
      notStarted,
      inProgress,
      done,
      unable,
      sent,
      activePicCount: activePics.size,
      avgDurMin: durSamples > 0 ? Math.round(totalDurMin / durSamples) : null,
    };
  }, [items]);

  const picHandoverGroups = useMemo<PicHandoverGroup[]>(() => {
    if (!run) return [];
    const workloadByCode = new Map(run.personWorkloads.map((pw) => [pw.code, pw.assignedLoad]));
    const itemsByPic = new Map<string, typeof items>();
    for (const item of items) {
      if (!item.person) continue;
      const list = itemsByPic.get(item.person.code);
      if (list) list.push(item);
      else itemsByPic.set(item.person.code, [item]);
    }

    const groups: PicHandoverGroup[] = [];
    for (const person of run.personnel) {
      const picItems = itemsByPic.get(person.code) || [];
      if (picItems.length === 0) continue;

      let doneCount = 0;
      let unableCount = 0;
      for (const { entry } of picItems) {
        if (entry.status === 'Unable') unableCount += 1;
        else if (entry.status === 'Done' || entry.done) doneCount += 1;
      }
      const completedCount = doneCount + unableCount;
      const totalCount = picItems.length;
      const fallbackLoad = picItems.reduce((sum, x) => sum + x.report.loadVal, 0);

      groups.push({
        person,
        reports: picItems.map((x) => x.report),
        assignedLoad: workloadByCode.get(person.code) ?? fallbackLoad,
        doneCount,
        unableCount,
        completedCount,
        totalCount,
        isReady: totalCount > 0 && completedCount === totalCount,
      });
    }
    return groups;
  }, [run, items]);

  const readyPicGroups = useMemo(
    () => picHandoverGroups.filter((g) => g.isReady),
    [picHandoverGroups]
  );

  const handleDownloadPicExcel = (group: PicHandoverGroup) => {
    if (!run || !group.isReady) return;
    try {
      const filename = exportPicHandoverToExcel({
        run,
        person: group.person,
        reports: group.reports,
        queue,
        assignedLoad: group.assignedLoad,
      });
      onNotify?.(
        'success',
        `Excel handover ${group.person.displayName} (${group.person.code}) berhasil didownload: ${filename}`
      );
    } catch (err) {
      onNotify?.(
        'warning',
        err instanceof Error ? err.message : 'Gagal mengekspor Excel handover PIC.'
      );
    }
  };

  const handleDownloadAllReadyExcel = () => {
    if (!run || readyPicGroups.length === 0) return;
    try {
      for (const group of readyPicGroups) {
        exportPicHandoverToExcel({
          run,
          person: group.person,
          reports: group.reports,
          queue,
          assignedLoad: group.assignedLoad,
        });
      }
      onNotify?.(
        'success',
        `${readyPicGroups.length} file Excel handover PIC siap berhasil didownload.`
      );
    } catch (err) {
      onNotify?.(
        'warning',
        err instanceof Error ? err.message : 'Gagal mengekspor Excel handover PIC.'
      );
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const statusOrder: Record<QueueWorkStatus, number> = {
      'In Progress': 0,
      'Not Started': 1,
      Unable: 2,
      Done: 3,
    };

    const filtered = items.filter(({ report, person, entry }) => {
      if (statusFilter !== 'ALL' && entry.status !== statusFilter) {
        return false;
      }
      if (picFilter !== 'ALL') {
        if (picFilter === 'UNASSIGNED' && person !== null) return false;
        if (picFilter !== 'UNASSIGNED' && person?.code !== picFilter) return false;
      }
      if (q) {
        const picName = person?.displayName.toLowerCase() || '';
        const picCode = person?.code.toLowerCase() || '';
        return (
          report.id.toLowerCase().includes(q) ||
          report.site.toLowerCase().includes(q) ||
          report.radar.toLowerCase().includes(q) ||
          report.frequency.toLowerCase().includes(q) ||
          report.reportName.toLowerCase().includes(q) ||
          entry.observedTrend.join(', ').toLowerCase().includes(q) ||
          (entry.unableReason || '').toLowerCase().includes(q) ||
          picName.includes(q) ||
          picCode.includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'PIC') {
        const pa = a.person?.displayName || 'ZZZ';
        const pb = b.person?.displayName || 'ZZZ';
        const cmp = pa.localeCompare(pb);
        if (cmp !== 0) return cmp;
        return a.report.deadlineMin - b.report.deadlineMin;
      }
      if (sortBy === 'STATUS') {
        const cmp = statusOrder[a.entry.status] - statusOrder[b.entry.status];
        if (cmp !== 0) return cmp;
        return a.report.deadlineMin - b.report.deadlineMin;
      }
      if (sortBy === 'ID') {
        return a.report.id.localeCompare(b.report.id, undefined, { numeric: true });
      }
      if (a.report.deadlineMin !== b.report.deadlineMin) {
        return a.report.deadlineMin - b.report.deadlineMin;
      }
      return a.report.id.localeCompare(b.report.id, undefined, { numeric: true });
    });
  }, [items, statusFilter, picFilter, sortBy, search]);

  if (!run) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Report Progress Empty</h2>
        <p className="mt-2 text-sm text-slate-600">
          Select a date &amp; shift or generate a reporting list so PICs can track execution status, observed trends, unable reasons, and timestamps.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <input
            type="date"
            value={draftDate}
            onChange={(e) => setDraftDate(e.target.value)}
            aria-label="Queue target date"
            className="font-mono-num rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={() => onSelectQueueShift(draftDate, 'Day', true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Load Dayshift
          </button>
          <button
            type="button"
            onClick={() => onSelectQueueShift(draftDate, 'Night', true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Load Nightshift
          </button>
          <button
            type="button"
            onClick={onGenerate}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <Play className="h-3.5 w-3.5" />
            Generate Reporting List
          </button>
        </div>
      </div>
    );
  }

  const defaultShiftLabel: 'Day' | 'Night' = run.isNight ? 'Night' : 'Day';
  const parsedDayStart = parseTimeToMinutes(dayStartTime);
  const dayStartMin = parsedDayStart.ok ? parsedDayStart.minutes : 360;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Report Progress ({run.shiftTitle})
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{formatDisplayDate(run.shiftDate)}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{counts.total}</span> reports
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{counts.notStarted}</span> not started
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num font-semibold text-[#0F4C81]">{counts.inProgress}</span> in progress
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num font-semibold text-emerald-700">{counts.done}</span> done
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num font-semibold text-red-700">{counts.unable}</span> unable
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{counts.sent}</span> sent
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetQueue}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Progress
          </button>
          <button
            type="button"
            onClick={onSyncToHistory}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <History className="h-3.5 w-3.5" />
            Sync to History
          </button>
        </div>
      </div>

      {/* Date & Shift Switcher Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-500" />
            <span className="text-xs font-semibold text-slate-700">Progress Date &amp; Shift</span>
          </div>

          <input
            type="date"
            value={draftDate}
            onChange={(e) => {
              const nextDate = e.target.value;
              setDraftDate(nextDate);
              if (nextDate) {
                onSelectQueueShift(nextDate, draftShift);
              }
            }}
            aria-label="Queue shift date"
            className="font-mono-num rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
          />

          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Day', 'Night'] as const).map((sh) => (
              <button
                key={sh}
                type="button"
                onClick={() => {
                  setDraftShift(sh);
                  onSelectQueueShift(draftDate, sh);
                }}
                className={`whitespace-nowrap shrink-0 rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  draftShift === sh
                    ? 'bg-white text-[#0F4C81] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sh === 'Day' ? 'Dayshift' : 'Nightshift'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectQueueShift(draftDate, draftShift, true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto"
          title="Rebuild this date & shift queue from latest Master Reports & Roster"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Rebuild From Master List
        </button>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-5 sm:divide-y-0">
        <div className="px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Not Started</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-slate-900">{counts.notStarted}</span>
            <span className="font-mono-num text-xs text-slate-500">/ {counts.total}</span>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs font-medium text-slate-500">In Progress</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-[#0F4C81]">{counts.inProgress}</span>
            <span className="text-xs text-slate-500">
              {counts.activePicCount > 0 ? `${counts.activePicCount} PIC active` : 'No active PIC'}
            </span>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Done</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-emerald-700">{counts.done}</span>
            <span className="font-mono-num text-xs text-slate-500">
              {counts.total > 0 ? `${Math.round((counts.done / counts.total) * 100)}%` : '0%'}
            </span>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Unable</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-red-700">{counts.unable}</span>
            <span className="text-xs text-slate-500">Link / connection</span>
          </div>
        </div>
        <div className="col-span-2 px-4 py-3 sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">Sent &amp; Avg Duration</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-slate-900">{counts.sent}</span>
            <span className="font-mono-num text-xs text-slate-500">
              {counts.avgDurMin !== null ? `· ${counts.avgDurMin}m avg` : '· sent'}
            </span>
          </div>
        </div>
      </div>

      {/* Per-PIC Excel Handover Downloads */}
      {picHandoverGroups.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <FileSpreadsheet className="h-4 w-4 text-[#0F4C81]" />
                Excel Handover Per PIC
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                <span className="font-mono-num font-semibold text-slate-700">
                  {readyPicGroups.length} / {picHandoverGroups.length}
                </span>{' '}
                PIC siap download (otomatis aktif setelah seluruh report PIC berstatus Done atau Unable).
              </p>
            </div>
            {readyPicGroups.length >= 2 && (
              <button
                type="button"
                onClick={handleDownloadAllReadyExcel}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start rounded-md bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68] sm:self-auto"
              >
                <Download className="h-3.5 w-3.5" />
                Download All Ready ({readyPicGroups.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-2 md:divide-x xl:grid-cols-3">
            {picHandoverGroups.map((group) => {
              const remaining = group.totalCount - group.completedCount;
              return (
                <div
                  key={group.person.code}
                  className={`flex items-center justify-between gap-3 px-4 py-3 ${
                    group.isReady ? 'bg-emerald-50/25' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {group.person.displayName}
                      <span className="ml-1.5 font-mono-num text-[11px] font-normal text-slate-500">
                        · {group.person.code}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      <span
                        className={`font-mono-num font-medium ${
                          group.isReady ? 'text-emerald-700' : 'text-slate-700'
                        }`}
                      >
                        {group.completedCount}/{group.totalCount} selesai
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono-num">{group.assignedLoad.toFixed(2)} load</span>
                      {group.unableCount > 0 && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono-num text-red-700">
                            {group.unableCount} unable
                          </span>
                        </>
                      )}
                      {!group.isReady && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono-num text-amber-700">
                            {remaining} tersisa
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!group.isReady}
                    onClick={() => handleDownloadPicExcel(group)}
                    title={
                      group.isReady
                        ? `Download Excel handover untuk ${group.person.displayName} (${group.person.code})`
                        : `Selesaikan ${remaining} report lagi untuk mengaktifkan download Excel PIC ini`
                    }
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      group.isReady
                        ? 'bg-[#0F4C81] text-white hover:bg-[#0c3d68]'
                        : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Excel
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(
              [
                ['ALL', `All (${counts.total})`],
                ['Not Started', `Not Started (${counts.notStarted})`],
                ['In Progress', `In Progress (${counts.inProgress})`],
                ['Done', `Done (${counts.done})`],
                ['Unable', `Unable (${counts.unable})`],
              ] as Array<[StatusFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
            aria-label="Filter queue by PIC"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="ALL">All PICs ({run.personnel.length})</option>
            {run.personnel.map((p) => (
              <option key={p.code} value={p.code}>
                {p.displayName} [{p.code}]
              </option>
            ))}
            <option value="UNASSIGNED">Unassigned</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as QueueSort)}
            aria-label="Sort report progress"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="DEADLINE">Sort: Deadline</option>
            <option value="PIC">Sort: PIC</option>
            <option value="STATUS">Sort: Status</option>
            <option value="ID">Sort: Report ID</option>
          </select>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ID, PIC, site, trend, reason..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none lg:w-64"
        />
      </div>

      {/* Report Queue Grid */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-3 py-2.5 whitespace-nowrap">Report ID</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                <th className="px-3 py-2.5 whitespace-nowrap">PIC</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Shift</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Site</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Radar</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Report Type</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Deadline</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Start Time</th>
                <th className="px-3 py-2.5 whitespace-nowrap">End Time</th>
                <th className="px-3 py-2.5 text-center whitespace-nowrap">Done</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Observed Trend</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Unable Reason</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Sent Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map(({ report, person, entry }) => {
                const effectiveRowShift = entry.shiftOverride || defaultShiftLabel;
                const durLabel = formatDurationLabel(entry.startTime, entry.endTime);
                const sentDiff = formatSentDiff(
                  entry.sentTime,
                  report.deadlineMin,
                  effectiveRowShift === 'Night',
                  dayStartMin
                );
                const rowBg =
                  entry.status === 'Done'
                    ? 'bg-emerald-50/35'
                    : entry.status === 'Unable'
                    ? 'bg-red-50/35'
                    : entry.status === 'In Progress'
                    ? 'bg-sky-50/40'
                    : 'bg-white';

                return (
                  <tr key={report.id} className={`${rowBg} hover:bg-slate-50/90 transition-colors`}>
                    <td className="font-mono-num px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                      {report.id}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <select
                        value={entry.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as QueueWorkStatus;
                          onUpdateEntry(report.id, {
                            status: nextStatus,
                            done: nextStatus === 'Done',
                          });
                        }}
                        aria-label={`Status for ${report.id}`}
                        className={`rounded border px-2 py-1 text-xs focus:border-[#0F4C81] focus:outline-none ${getStatusSelectClass(
                          entry.status
                        )}`}
                      >
                        <option value="Not Started">Not Started</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Done">Done</option>
                        <option value="Unable">Unable</option>
                      </select>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {person ? (
                        <span className="font-medium text-slate-900">
                          {person.displayName}
                          <span className="ml-1.5 font-mono-num text-[11px] font-normal text-slate-500">
                            · {person.code}
                          </span>
                        </span>
                      ) : (
                        <span className="font-medium text-red-700">Unassigned</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <select
                        value={effectiveRowShift}
                        onChange={(e) =>
                          onUpdateEntry(report.id, {
                            shiftOverride: e.target.value as 'Day' | 'Night',
                          })
                        }
                        aria-label={`Shift for ${report.id}`}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-[#0F4C81] focus:outline-none"
                      >
                        <option value="Day">Day</option>
                        <option value="Night">Night</option>
                      </select>
                    </td>
                    <td className="px-3 py-2 text-slate-800 whitespace-nowrap">{report.site}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{report.radar}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap" title={report.reportName}>
                      {report.frequency}
                    </td>
                    <td className="font-mono-num px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                      {minToText(report.deadlineMin)}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <input
                          type="time"
                          value={entry.startTime}
                          onChange={(e) =>
                            onUpdateEntry(report.id, { startTime: e.target.value })
                          }
                          aria-label={`Start time for ${report.id}`}
                          className="font-mono-num w-[104px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEntry(report.id, { startTime: getCurrentHHMM() })
                          }
                          title="Stamp current time as Start Time"
                          aria-label={`Stamp current start time for ${report.id}`}
                          className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-slate-300 hover:text-[#0F4C81]"
                        >
                          <Clock className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <input
                          type="time"
                          value={entry.endTime}
                          onChange={(e) =>
                            onUpdateEntry(report.id, { endTime: e.target.value })
                          }
                          aria-label={`End time for ${report.id}`}
                          className="font-mono-num w-[104px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEntry(report.id, { endTime: getCurrentHHMM() })
                          }
                          title="Stamp current time as End Time"
                          aria-label={`Stamp current end time for ${report.id}`}
                          className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-slate-300 hover:text-[#0F4C81]"
                        >
                          <Clock className="h-3 w-3" />
                        </button>
                      </div>
                      {durLabel && (
                        <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
                          Duration: {durLabel}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={entry.done}
                          onChange={(e) =>
                            onUpdateEntry(report.id, { done: e.target.checked })
                          }
                          aria-label={`Done status for ${report.id}`}
                          className="h-4 w-4 rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                        />
                        <span
                          className={`text-xs font-medium ${
                            entry.done
                              ? 'text-emerald-700'
                              : entry.status === 'Unable'
                              ? 'text-red-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {entry.done ? 'Yes' : entry.status === 'Unable' ? 'Unable' : 'No'}
                        </span>
                      </label>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <ObservedTrendPicker
                        reportId={report.id}
                        selected={entry.observedTrend}
                        disabled={entry.status === 'Unable'}
                        onChange={(nextTrends) =>
                          onUpdateEntry(report.id, {
                            observedTrend: nextTrends,
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {(() => {
                        const rawReason = entry.unableReason || '';
                        const isOther =
                          rawReason === 'Other' ||
                          (rawReason !== '' && !PRESET_UNABLE_REASONS.has(rawReason));
                        const selectVal = isOther ? 'Other' : rawReason;
                        return (
                          <div className="space-y-1">
                            <select
                              value={selectVal}
                              onChange={(e) =>
                                onUpdateEntry(report.id, {
                                  unableReason: e.target.value,
                                })
                              }
                              disabled={entry.done}
                              aria-label={`Unable reason for ${report.id}`}
                              className={`w-[156px] rounded border px-2 py-1 text-xs focus:border-[#0F4C81] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${
                                rawReason
                                  ? 'border-red-300 bg-red-50/70 font-semibold text-red-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              <option value="">-- Reason --</option>
                              {UNABLE_REASON_OPTIONS.map((reason) => (
                                <option key={reason} value={reason}>
                                  {reason}
                                </option>
                              ))}
                            </select>
                            {isOther && !entry.done && (
                              <input
                                type="text"
                                value={rawReason === 'Other' ? '' : rawReason}
                                onChange={(e) => {
                                  const typed = e.target.value;
                                  onUpdateEntry(report.id, {
                                    status: 'Unable',
                                    unableReason: typed.length > 0 ? typed : 'Other',
                                  });
                                }}
                                placeholder="Isi alasan unable..."
                                aria-label={`Custom unable reason for ${report.id}`}
                                className="w-[156px] rounded border border-red-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                              />
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <input
                          type="time"
                          value={entry.sentTime}
                          onChange={(e) =>
                            onUpdateEntry(report.id, { sentTime: e.target.value })
                          }
                          aria-label={`Sent time for ${report.id}`}
                          className="font-mono-num w-[104px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEntry(report.id, { sentTime: getCurrentHHMM() })
                          }
                          title="Stamp current time as Sent Time"
                          aria-label={`Stamp current sent time for ${report.id}`}
                          className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-slate-300 hover:text-[#0F4C81]"
                        >
                          <Clock className="h-3 w-3" />
                        </button>
                      </div>
                      {sentDiff && (
                        <div
                          className={`mt-0.5 font-mono-num text-[11px] ${
                            sentDiff.late ? 'font-semibold text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {sentDiff.label}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={14} className="px-4 py-10 text-center text-xs text-slate-500">
                    No reports match the selected queue filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TopScrollContainer>
      </div>
    </div>
  );
};
