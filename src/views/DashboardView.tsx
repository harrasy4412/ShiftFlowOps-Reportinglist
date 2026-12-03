import React, { useMemo, useState } from 'react';
import { Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import { formatDisplayDate, minToText } from '../engine/timeUtils';
import { GeneratedRun, WarningSeverity } from '../types/reporting';

interface DashboardViewProps {
  run: GeneratedRun | null;
  onGenerate: () => void;
  onRecalculate: () => void;
  onIterateAgain: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  run,
  onGenerate,
  onRecalculate,
  onIterateAgain,
}) => {
  const [warnFilter, setWarnFilter] = useState<'ALL' | WarningSeverity>('ALL');

  const filteredWarnings = useMemo(() => {
    if (!run) return [];
    if (warnFilter === 'ALL') return run.warnings;
    return run.warnings.filter((w) => w.severity === warnFilter);
  }, [run, warnFilter]);

  if (!run) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Operational Dashboard Empty</h2>
        <p className="mt-2 text-sm text-slate-600">
          Run Generate Reporting List to compute role utilization, PIC workload balance, and operational warnings.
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

  return (
    <div className="space-y-6">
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

        <div className="flex items-center gap-2">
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

      {/* Top Metrics & Role Summary Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* KPI Key-Value Summary */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Shift Summary Metrics</h2>
          </div>
          <dl className="divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-slate-600">Total Reports</dt>
              <dd className="font-mono-num font-semibold text-slate-900">{run.totalReports}</dd>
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
            <h2 className="text-sm font-semibold text-slate-900">Capacity & Utilization by Role</h2>
          </div>
          <div className="overflow-x-auto">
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
          </div>
        </div>
      </div>

      {/* Workload Per PIC Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Workload Per PIC</h2>
        </div>
        <div className="overflow-x-auto">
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
        </div>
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
        <div className="overflow-x-auto">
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
        </div>
      </div>
    </div>
  );
};
