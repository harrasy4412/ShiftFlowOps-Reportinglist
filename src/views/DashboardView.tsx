import React, { useMemo, useState } from 'react';
import { ListChecks, Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import { TopScrollContainer } from '../components/TopScrollContainer';
import {
  durationMinutes,
  formatDisplayDate,
  minToText,
  parseTimeToMinutes,
} from '../engine/timeUtils';
import {
  GeneratedRun,
  OBSERVED_TREND_OPTIONS,
  ObservedTrendType,
  ReportQueueEntry,
  UNABLE_REASON_OPTIONS,
  WarningSeverity,
  normalizeObservedTrends,
} from '../types/reporting';

interface DashboardViewProps {
  run: GeneratedRun | null;
  queue: Record<string, ReportQueueEntry>;
  dayStartTime: string;
  onGenerate: () => void;
  onRecalculate: () => void;
  onIterateAgain: () => void;
  onOpenQueue: () => void;
}

const HIGH_RISK_TRENDS = new Set<ObservedTrendType>([
  'Failure Pattern',
  'Slip Pattern',
  'Material Detachment',
  'Rapid Movement',
]);

function getTrendBarColor(trend: ObservedTrendType): string {
  if (HIGH_RISK_TRENDS.has(trend)) return 'bg-red-600';
  if (trend === 'Progressive') return 'bg-amber-500';
  if (trend === 'Linear' || trend === 'Regressive') return 'bg-[#0F4C81]';
  return 'bg-emerald-600';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  run,
  queue,
  dayStartTime,
  onGenerate,
  onRecalculate,
  onIterateAgain,
  onOpenQueue,
}) => {
  const [warnFilter, setWarnFilter] = useState<'ALL' | WarningSeverity>('ALL');
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);

  const filteredWarnings = useMemo(() => {
    if (!run) return [];
    if (warnFilter === 'ALL') return run.warnings;
    return run.warnings.filter((w) => w.severity === warnFilter);
  }, [run, warnFilter]);

  const queueAnalytics = useMemo(() => {
    if (!run) return null;
    const parsedDayStart = parseTimeToMinutes(dayStartTime);
    const dayStartMin = parsedDayStart.ok ? parsedDayStart.minutes : 360;

    let notStarted = 0;
    let inProgress = 0;
    let done = 0;
    let unable = 0;
    let sent = 0;
    let onTime = 0;
    let late = 0;
    let totalDurMin = 0;
    let durSamples = 0;
    let highRiskCount = 0;
    let routineTrendCount = 0;
    let doneWithoutTrend = 0;

    const trendCounts: Record<ObservedTrendType, number> = {
      'Failure Pattern': 0,
      'Slip Pattern': 0,
      'Material Detachment': 0,
      'Rapid Movement': 0,
      Linear: 0,
      Progressive: 0,
      Regressive: 0,
      'No Significant': 0,
    };

    const unableCounts: Record<string, number> = {
      'Link Down': 0,
      'Lost connection': 0,
      'Insufficient Data': 0,
      Other: 0,
      Unspecified: 0,
    };

    const perPicQueue: Record<
      string,
      { total: number; done: number; inProgress: number; unable: number }
    > = {};

    // Hourly timeline buckets across 12-hour shift window
    const startHourBase = run.isNight ? 18 : 6;
    const hourlyBuckets = Array.from({ length: 12 }, (_, idx) => {
      const hour24 = (startHourBase + idx) % 24;
      return {
        label: `${String(hour24).padStart(2, '0')}:00`,
        hour24,
        total: 0,
        load: 0,
        done: 0,
        inProgress: 0,
        notStarted: 0,
        unable: 0,
      };
    });

    for (const rep of run.reports) {
      const asg = run.assignments[rep.id];
      const picCode = asg?.personCode || '';
      if (picCode) {
        if (!perPicQueue[picCode]) {
          perPicQueue[picCode] = { total: 0, done: 0, inProgress: 0, unable: 0 };
        }
        perPicQueue[picCode].total += 1;
      }

      const q = queue[rep.id];
      const status = q?.status || 'Not Started';

      if (status === 'Done' || q?.done) {
        done += 1;
        if (picCode) perPicQueue[picCode].done += 1;
        const trends = normalizeObservedTrends(q?.observedTrend);
        if (trends.length > 0) {
          for (const t of trends) {
            trendCounts[t] += 1;
          }
          if (trends.some((t) => HIGH_RISK_TRENDS.has(t))) {
            highRiskCount += 1;
          } else {
            routineTrendCount += 1;
          }
        } else {
          doneWithoutTrend += 1;
        }
      } else if (status === 'Unable') {
        unable += 1;
        if (picCode) perPicQueue[picCode].unable += 1;
        const rawReason = (q?.unableReason || '').trim();
        if (!rawReason) {
          unableCounts.Unspecified = (unableCounts.Unspecified || 0) + 1;
        } else if (
          rawReason === 'Link Down' ||
          rawReason === 'Lost connection' ||
          rawReason === 'Insufficient Data'
        ) {
          unableCounts[rawReason] = (unableCounts[rawReason] || 0) + 1;
        } else {
          unableCounts.Other = (unableCounts.Other || 0) + 1;
        }
      } else if (status === 'In Progress') {
        inProgress += 1;
        if (picCode) perPicQueue[picCode].inProgress += 1;
      } else {
        notStarted += 1;
      }

      if (q?.startTime && q?.endTime) {
        const d = durationMinutes(q.startTime, q.endTime);
        if (d !== null) {
          totalDurMin += d;
          durSamples += 1;
        }
      }

      if (q?.sentTime) {
        const parsed = parseTimeToMinutes(q.sentTime);
        if (parsed.ok) {
          sent += 1;
          let sentRel = parsed.minutes;
          if (run.isNight && sentRel <= dayStartMin) {
            sentRel += 1440;
          }
          if (sentRel > rep.deadlineMin) {
            late += 1;
          } else {
            onTime += 1;
          }
        }
      }

      // Assign to shift hour bucket (using hour of deadlineMin; exact boundary like 18:00/06:00 snaps to last bucket)
      const relHour = Math.floor((rep.deadlineMin - startHourBase * 60) / 60);
      const bucketIdx = Math.max(0, Math.min(11, relHour));
      const b = hourlyBuckets[bucketIdx];
      b.total += 1;
      b.load += rep.loadVal;
      if (status === 'Done' || q?.done) b.done += 1;
      else if (status === 'Unable') b.unable += 1;
      else if (status === 'In Progress') b.inProgress += 1;
      else b.notStarted += 1;
    }

    const total = run.reports.length;
    const processed = done + unable;
    const completionPct = total > 0 ? Math.round((processed / total) * 100) : 0;
    const onTimePct = sent > 0 ? Math.round((onTime / sent) * 100) : null;
    const avgDurMin = durSamples > 0 ? Math.round(totalDurMin / durSamples) : null;
    const maxHourTotal = Math.max(1, ...hourlyBuckets.map((b) => b.total));
    const peakBucket = hourlyBuckets.reduce(
      (best, cur) => (cur.total > best.total ? cur : best),
      hourlyBuckets[0]
    );

    return {
      total,
      notStarted,
      inProgress,
      done,
      unable,
      processed,
      completionPct,
      sent,
      onTime,
      late,
      onTimePct,
      avgDurMin,
      highRiskCount,
      routineTrendCount,
      doneWithoutTrend,
      trendCounts,
      unableCounts,
      perPicQueue,
      hourlyBuckets,
      maxHourTotal,
      peakBucket,
    };
  }, [run, queue, dayStartTime]);

  if (!run || !queueAnalytics) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Operational Dashboard Empty</h2>
        <p className="mt-2 text-sm text-slate-600">
          Run Generate Reporting List to compute role utilization, PIC workload balance, Report Progress execution charts, and operational warnings.
        </p>
        <button
          type="button"
          onClick={onGenerate}
          className="mt-5 inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c3d68]"
        >
          <Play className="h-4 w-4" />
          Generate Reporting List
        </button>
      </div>
    );
  }

  const totalRolePeople = run.roleSummary.reduce((s, r) => s + r.people, 0);
  const totalRoleCap = run.roleSummary.reduce((s, r) => s + r.capacity, 0);
  const totalRoleAssigned = run.roleSummary.reduce((s, r) => s + r.assignedLoad, 0);
  const totalRoleUtil = totalRoleCap > 0 ? totalRoleAssigned / totalRoleCap : 0;

  // Donut SVG geometry (radius 44, circumference = 2 * pi * 44)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const donutSlices = [
    { label: 'Done', value: queueAnalytics.done, color: '#16A34A', textClass: 'text-emerald-700' },
    { label: 'In Progress', value: queueAnalytics.inProgress, color: '#0F4C81', textClass: 'text-[#0F4C81]' },
    { label: 'Not Started', value: queueAnalytics.notStarted, color: '#CBD5E1', textClass: 'text-slate-600' },
    { label: 'Unable', value: queueAnalytics.unable, color: '#DC2626', textClass: 'text-red-700' },
  ];

  let runningOffset = 0;
  const donutSegments = donutSlices.map((slice) => {
    const frac = queueAnalytics.total > 0 ? slice.value / queueAnalytics.total : 0;
    const len = frac * circumference;
    const seg = { ...slice, len, offset: runningOffset };
    runningOffset += len;
    return seg;
  });

  const maxTrendCount = Math.max(1, ...Object.values(queueAnalytics.trendCounts));
  const maxPicBarLoad = Math.max(
    1,
    ...run.personWorkloads.map((pw) => Math.max(pw.maxLoad, pw.assignedLoad))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operational Dashboard — {run.shiftTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{formatDisplayDate(run.shiftDate)}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Mode: {run.loadMode}</span>
            {run.loadMode === 'History' && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="font-mono-num">Capacity scale {run.loadScale.toFixed(3)}×</span>
              </>
            )}
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Overall status: <StatusLabel value={run.overallStatus} /></span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQueue}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ListChecks className="h-3.5 w-3.5 text-[#0F4C81]" />
            Open Report Progress
          </button>
          <button
            type="button"
            onClick={onRecalculate}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Recalculate
          </button>
          <button
            type="button"
            onClick={onIterateAgain}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Iterate Again
          </button>
        </div>
      </div>

      {run.warnings.some((w) => w.message.includes('LOCKED ASSIGNMENT CONFLICT')) && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 space-y-1"
        >
          <div className="font-semibold text-red-800">
            LOCKED ASSIGNMENT CONFLICT DETECTED
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-red-800">
            {run.warnings
              .filter((w) => w.message.includes('LOCKED ASSIGNMENT CONFLICT'))
              .map((w) => (
                <li key={w.id}>{w.message}</li>
              ))}
          </ul>
        </div>
      )}

      {/* Operational Summary Strip (Report Progress Live Execution) */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Progress Completion</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-bold text-slate-900">
              {queueAnalytics.completionPct}%
            </span>
            <span className="font-mono-num text-xs text-slate-500">
              ({queueAnalytics.processed}/{queueAnalytics.total})
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            <span className="font-mono-num font-medium text-emerald-700">{queueAnalytics.done}</span> Done
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono-num font-medium text-[#0F4C81]">{queueAnalytics.inProgress}</span> In Progress
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono-num">{queueAnalytics.notStarted}</span> Not Started
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Observed Slope Trends</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-bold text-slate-900">
              {queueAnalytics.highRiskCount}
            </span>
            <span className="text-xs text-slate-500">critical/elevated patterns</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            <span className="font-mono-num font-medium text-emerald-700">
              {queueAnalytics.routineTrendCount}
            </span>{' '}
            routine trends
            {queueAnalytics.doneWithoutTrend > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-700">
                  {queueAnalytics.doneWithoutTrend} untagged
                </span>
              </>
            )}
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Unable to Generate</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono-num text-2xl font-bold ${
                queueAnalytics.unable > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {queueAnalytics.unable}
            </span>
            <span className="text-xs text-slate-500">
              {queueAnalytics.total > 0
                ? `${Math.round((queueAnalytics.unable / queueAnalytics.total) * 100)}% of queue`
                : '0%'}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600">
            <span>
              <span className="font-mono-num">{queueAnalytics.unableCounts['Link Down'] || 0}</span> Link Down
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-mono-num">
                {queueAnalytics.unableCounts['Lost connection'] || 0}
              </span>{' '}
              Lost connection
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-mono-num">
                {queueAnalytics.unableCounts['Insufficient Data'] || 0}
              </span>{' '}
              Insufficient Data
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-mono-num">{queueAnalytics.unableCounts.Other || 0}</span> Other
            </span>
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Delivery &amp; Turnaround</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-bold text-slate-900">
              {queueAnalytics.onTimePct !== null ? `${queueAnalytics.onTimePct}%` : '-'}
            </span>
            <span className="text-xs text-slate-500">
              {queueAnalytics.sent > 0
                ? `on time (${queueAnalytics.onTime}/${queueAnalytics.sent})`
                : 'awaiting sent time'}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            <span className="font-mono-num">{queueAnalytics.late}</span> late
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>
              Avg work:{' '}
              <span className="font-mono-num font-medium text-slate-900">
                {queueAnalytics.avgDurMin !== null ? `${queueAnalytics.avgDurMin}m` : '-'}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Queue Status Breakdown & Observed Trend Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Donut Chart: Report Progress Execution Breakdown */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Report Progress Status &amp; Unable Reasons
            </h2>
            <span className="font-mono-num text-xs text-slate-500">
              {queueAnalytics.total} reports
            </span>
          </div>
          <div className="flex flex-col items-center gap-6 p-5 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label="Report Progress Status Breakdown">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="16"
                />
                {donutSegments.map(
                  (seg) =>
                    seg.len > 0 && (
                      <circle
                        key={seg.label}
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={`${seg.len} ${circumference}`}
                        strokeDashoffset={-seg.offset}
                      />
                    )
                )}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-num text-xl font-bold text-slate-900">
                  {queueAnalytics.completionPct}%
                </span>
                <span className="text-[11px] text-slate-500">Processed</span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2.5 text-xs">
              {donutSlices.map((slice) => {
                const pct =
                  queueAnalytics.total > 0
                    ? Math.round((slice.value / queueAnalytics.total) * 100)
                    : 0;
                return (
                  <div key={slice.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className={`font-medium ${slice.textClass}`}>{slice.label}</span>
                      <span className="font-mono-num text-slate-700">
                        {slice.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full transition-all duration-200"
                        style={{ width: `${pct}%`, backgroundColor: slice.color }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                {UNABLE_REASON_OPTIONS.map((reason) => (
                  <span key={reason}>
                    {reason}:{' '}
                    <span className="font-mono-num font-semibold text-slate-900">
                      {queueAnalytics.unableCounts[reason] || 0}
                    </span>
                  </span>
                ))}
                {(queueAnalytics.unableCounts.Unspecified || 0) > 0 && (
                  <span>
                    Unspecified:{' '}
                    <span className="font-mono-num font-semibold text-slate-900">
                      {queueAnalytics.unableCounts.Unspecified}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Bar Chart: Observed Trends (Done Reports) */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Observed Trend Distribution (Done Reports)
            </h2>
            <span className="font-mono-num text-xs text-slate-500">
              {queueAnalytics.done} done
            </span>
          </div>
          <div className="space-y-2.5 p-5">
            {OBSERVED_TREND_OPTIONS.map((trend) => {
              const count = queueAnalytics.trendCounts[trend];
              const pctWidth = Math.round((count / maxTrendCount) * 100);
              return (
                <div key={trend} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-5 truncate font-medium text-slate-700" title={trend}>
                    {trend}
                  </div>
                  <div className="col-span-5">
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className={`h-full transition-all duration-200 ${getTrendBarColor(trend)}`}
                        style={{ width: `${count > 0 ? Math.max(6, pctWidth) : 0}%` }}
                      />
                    </div>
                  </div>
                  <div className="col-span-2 font-mono-num text-right font-semibold text-slate-900">
                    {count}
                  </div>
                </div>
              );
            })}
            {queueAnalytics.done === 0 && (
              <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Mark reports as Done and pick an observed trend in Report Progress to populate this chart.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2: Hourly Timeline & PIC Workload Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Stacked Column Chart: Hourly Shift Deadlines & Progress */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Hourly Shift Deadlines &amp; Report Progress
            </h2>
            <span className="font-mono-num text-xs text-slate-500">
              Peak: {queueAnalytics.peakBucket.label} ({queueAnalytics.peakBucket.total} reports ·{' '}
              {queueAnalytics.peakBucket.load.toFixed(1)} load)
            </span>
          </div>
          <div className="p-5">
            <div className="flex h-44 items-end gap-2 border-b border-slate-200 pb-2">
              {queueAnalytics.hourlyBuckets.map((b, idx) => {
                const totalHeightPct = Math.round((b.total / queueAnalytics.maxHourTotal) * 100);
                const doneH = b.total > 0 ? (b.done / b.total) * 100 : 0;
                const progH = b.total > 0 ? (b.inProgress / b.total) * 100 : 0;
                const unableH = b.total > 0 ? (b.unable / b.total) * 100 : 0;
                const notStartedH = Math.max(0, 100 - doneH - progH - unableH);
                const isHovered = hoveredHourIdx === idx;

                return (
                  <div
                    key={b.label}
                    onMouseEnter={() => setHoveredHourIdx(idx)}
                    onMouseLeave={() => setHoveredHourIdx(null)}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <span className="font-mono-num mb-1 text-[10px] font-medium text-slate-600">
                      {b.total > 0 ? b.total : ''}
                    </span>
                    <div
                      className={`flex w-full max-w-[26px] flex-col-reverse overflow-hidden rounded-t-sm transition-opacity ${
                        isHovered ? 'ring-2 ring-[#0F4C81]/40' : ''
                      }`}
                      style={{ height: `${b.total > 0 ? Math.max(8, totalHeightPct * 0.82) : 0}%` }}
                    >
                      {doneH > 0 && (
                        <div className="w-full bg-emerald-600" style={{ height: `${doneH}%` }} />
                      )}
                      {progH > 0 && (
                        <div className="w-full bg-[#0F4C81]" style={{ height: `${progH}%` }} />
                      )}
                      {notStartedH > 0 && (
                        <div className="w-full bg-slate-300" style={{ height: `${notStartedH}%` }} />
                      )}
                      {unableH > 0 && (
                        <div className="w-full bg-red-600" style={{ height: `${unableH}%` }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-2 text-center">
              {queueAnalytics.hourlyBuckets.map((b) => (
                <div key={b.label} className="font-mono-num flex-1 text-[10px] text-slate-500">
                  {b.label.slice(0, 2)}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-emerald-600 inline-block rounded-xs" /> Done
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-[#0F4C81] inline-block rounded-xs" /> In Progress
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-slate-300 inline-block rounded-xs" /> Not Started
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-red-600 inline-block rounded-xs" /> Unable
                </span>
              </div>
              {hoveredHourIdx !== null && (
                <span className="font-mono-num font-medium text-slate-900">
                  {queueAnalytics.hourlyBuckets[hoveredHourIdx].label}:{' '}
                  {queueAnalytics.hourlyBuckets[hoveredHourIdx].total} rpt ·{' '}
                  {queueAnalytics.hourlyBuckets[hoveredHourIdx].load.toFixed(2)} load
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Horizontal Bar Chart: PIC Load vs Max Capacity */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              PIC Load vs Max Capacity &amp; Queue Progress
            </h2>
            <span className="font-mono-num text-xs text-slate-500">
              {run.personnel.length} active PICs
            </span>
          </div>
          <div className="max-h-64 space-y-2.5 overflow-y-auto p-5">
            {run.personWorkloads
              .filter((pw) => !(pw.role === 'SPECIAL' && pw.reportCount === 0 && pw.assignedLoad === 0))
              .map((pw) => {
                const loadW = Math.round((pw.assignedLoad / maxPicBarLoad) * 100);
                const capMarker = Math.min(100, Math.round((pw.maxLoad / maxPicBarLoad) * 100));
                const pq = queueAnalytics.perPicQueue[pw.code] || {
                  total: pw.reportCount,
                  done: 0,
                  inProgress: 0,
                  unable: 0,
                };
                const barColor =
                  pw.status === 'CRITICAL'
                    ? 'bg-red-600'
                    : pw.status === 'WARNING'
                    ? 'bg-amber-500'
                    : 'bg-[#0F4C81]';

                return (
                  <div key={pw.code} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <div className="col-span-4 truncate font-medium text-slate-800">
                      {pw.displayName}{' '}
                      <span className="font-mono-num text-[11px] text-slate-500">[{pw.code}]</span>
                    </div>
                    <div className="col-span-5">
                      <div className="relative h-3 w-full overflow-hidden rounded-sm bg-slate-100">
                        <div
                          className={`h-full ${barColor}`}
                          style={{ width: `${pw.assignedLoad > 0 ? Math.max(3, loadW) : 0}%` }}
                        />
                        {pw.maxLoad > 0 && (
                          <div
                            title={`Max capacity: ${pw.maxLoad.toFixed(2)}`}
                            className="absolute inset-y-0 w-0.5 bg-slate-900/70"
                            style={{ left: `${capMarker}%` }}
                          />
                        )}
                      </div>
                    </div>
                    <div className="col-span-3 font-mono-num text-right text-[11px] text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {pw.assignedLoad.toFixed(1)}
                      </span>
                      /{pw.maxLoad.toFixed(1)}{' '}
                      <span className="text-slate-500">
                        ({pq.done}/{pq.total} done)
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Top Metrics & Role Summary Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* KPI Key-Value Summary */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Shift Summary Metrics</h2>
          </div>
          <dl className="divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Total Reports / Queue Done</dt>
              <dd className="font-mono-num font-semibold text-slate-900">
                {run.totalReports} / {queueAnalytics.done} done ({queueAnalytics.unable} unable)
              </dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Total Load</dt>
              <dd className="font-mono-num font-semibold text-slate-900">{run.totalLoad.toFixed(2)}</dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Positions on Duty</dt>
              <dd className="font-mono-num font-semibold text-slate-900">{run.personnel.length}</dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Highest Individual Load</dt>
              <dd className="font-mono-num font-semibold text-slate-900">
                {run.highestLoad.value.toFixed(2)}{' '}
                <span className="font-sans font-normal text-slate-500">({run.highestLoad.name || '-'})</span>
              </dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Lowest Individual Load</dt>
              <dd className="font-mono-num font-semibold text-slate-900">
                {run.lowestLoad.value.toFixed(2)}{' '}
                <span className="font-sans font-normal text-slate-500">({run.lowestLoad.name || '-'})</span>
              </dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Average Load / Position</dt>
              <dd className="font-mono-num font-semibold text-slate-900">{run.averageLoad.toFixed(2)}</dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Deadline / Capacity / Non-Pref</dt>
              <dd className="font-mono-num font-semibold text-slate-900">
                {run.deadlineWarnCount} / {run.capacityWarnCount} / {run.nonPrefCount}
              </dd>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Total Objective Cost (lower = better)</dt>
              <dd className="font-mono-num font-semibold text-[#0F4C81]">
                {Math.round(run.totalObjective).toLocaleString()}
              </dd>
            </div>
          </dl>
        </div>

        {/* Role Capacity Table */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Capacity &amp; Utilization by Role</h2>
          </div>
          <TopScrollContainer>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">People</th>
                  <th className="px-4 py-2.5 text-right">Capacity</th>
                  <th className="px-4 py-2.5 text-right">Assigned Load</th>
                  <th className="px-4 py-2.5 text-right">Utilization</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {run.roleSummary.map((row) => (
                  <tr key={row.role} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{row.role}</td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">{row.people}</td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {row.capacity.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right font-medium text-slate-900">
                      {row.assignedLoad.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-800">
                      {Math.round(row.utilization * 100)}%
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusLabel value={row.status} />
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-semibold text-slate-900">
                  <td className="px-4 py-2.5">TOTAL</td>
                  <td className="font-mono-num px-4 py-2.5 text-right">{totalRolePeople}</td>
                  <td className="font-mono-num px-4 py-2.5 text-right">{totalRoleCap.toFixed(2)}</td>
                  <td className="font-mono-num px-4 py-2.5 text-right">{totalRoleAssigned.toFixed(2)}</td>
                  <td className="font-mono-num px-4 py-2.5 text-right">{Math.round(totalRoleUtil * 100)}%</td>
                  <td className="px-4 py-2.5">
                    <StatusLabel value={run.overallStatus} />
                  </td>
                </tr>
              </tbody>
            </table>
          </TopScrollContainer>
        </div>
      </div>

      {/* Workload Per PIC Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Workload &amp; Queue Progress Per PIC</h2>
        </div>
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-4 py-2.5">PIC [Code]</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Max Load</th>
                <th className="px-4 py-2.5 text-right">Assigned Load</th>
                <th className="px-4 py-2.5">Utilization</th>
                <th className="px-4 py-2.5 text-right">Due by {minToText(run.cutoff1Min)}</th>
                <th className="px-4 py-2.5 text-right">Due by {minToText(run.cutoff2Min)}</th>
                <th className="px-4 py-2.5 text-right"># Reports</th>
                <th className="px-4 py-2.5 text-right">Queue Progress</th>
                <th className="px-4 py-2.5 text-right">Last Completion</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {run.personWorkloads.map((pw) => {
                const pct = Math.round(pw.utilization * 100);
                const barWidth = Math.min(100, Math.max(0, pct));
                const barColor =
                  pw.status === 'CRITICAL'
                    ? 'bg-red-600'
                    : pw.status === 'WARNING'
                    ? 'bg-amber-500'
                    : 'bg-[#0F4C81]';
                const pq = queueAnalytics.perPicQueue[pw.code] || {
                  total: pw.reportCount,
                  done: 0,
                  inProgress: 0,
                  unable: 0,
                };

                return (
                  <tr key={pw.code} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {pw.displayName}{' '}
                      <span className="font-mono-num text-slate-500">[{pw.code}]</span>
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-slate-600">{pw.role}</td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {pw.maxLoad.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right font-semibold text-slate-900">
                      {pw.assignedLoad.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full ${barColor}`} style={{ width: `${barWidth}%` }} />
                        </div>
                        <span className="font-mono-num w-9 text-right text-slate-700">{pct}%</span>
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {pw.early1Load.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {pw.early2Load.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {pw.reportCount}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right whitespace-nowrap text-slate-700">
                      <span className="font-semibold text-emerald-700">{pq.done}</span>/{pq.total}
                      {pq.inProgress > 0 && (
                        <span className="ml-1 text-[#0F4C81]">· {pq.inProgress} active</span>
                      )}
                      {pq.unable > 0 && (
                        <span className="ml-1 text-red-700">· {pq.unable} unable</span>
                      )}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-slate-700">
                      {pw.reportCount > 0 && run.effectiveMinPerLoad > 0 && pw.lastDoneMin > 0
                        ? minToText(pw.lastDoneMin)
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusLabel value={pw.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TopScrollContainer>
      </div>

      {/* Warnings List */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Operational Warnings ({run.warnings.length})
          </h2>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setWarnFilter(sev)}
                className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  warnFilter === sev
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sev === 'ALL' ? 'All' : sev}
              </button>
            ))}
          </div>
        </div>
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="w-12 px-4 py-2.5 text-right">#</th>
                <th className="w-28 px-4 py-2.5">Severity</th>
                <th className="w-28 px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWarnings.map((w, idx) => (
                <tr key={`${w.id}-${idx}`} className="hover:bg-slate-50/70">
                  <td className="font-mono-num px-4 py-2.5 text-right text-slate-500">{idx + 1}</td>
                  <td className="px-4 py-2.5">
                    <StatusLabel value={w.severity} />
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-slate-700">{w.category}</td>
                  <td className="px-4 py-2.5 text-slate-800">{w.message}</td>
                </tr>
              ))}
              {filteredWarnings.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    No warnings in this category.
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
