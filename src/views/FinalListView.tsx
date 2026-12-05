import React, { useMemo, useState } from 'react';
import { Download, Play, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { formatDisplayDate, minToText } from '../engine/timeUtils';
import { GeneratedRun, PoolReport, WorkingPerson } from '../types/reporting';

interface FinalListViewProps {
  run: GeneratedRun | null;
  onOverridePic: (reportId: string, newPersonCode: string) => void;
  onRecalculate: () => void;
  onIterateAgain: () => void;
  onResetAuto: () => void;
  onExportExcel: () => void;
  onGenerate: () => void;
}

interface OrderedFinalItem {
  rowNo: number;
  report: PoolReport;
  person: WorkingPerson | null;
  isGroupStart: boolean;
}

export const FinalListView: React.FC<FinalListViewProps> = ({
  run,
  onOverridePic,
  onRecalculate,
  onIterateAgain,
  onResetAuto,
  onExportExcel,
  onGenerate,
}) => {
  const [search, setSearch] = useState('');
  const [picFilter, setPicFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OK' | 'ISSUES' | 'MANUAL' | 'FIXED'>('ALL');

  const orderedRows = useMemo<OrderedFinalItem[]>(() => {
    if (!run) return [];
    const list: Array<{ report: PoolReport; person: WorkingPerson | null }> = [];
    for (const per of run.personnel) {
      for (const rep of run.reports) {
        if (run.assignments[rep.id]?.personCode === per.code) {
          list.push({ report: rep, person: per });
        }
      }
    }
    for (const rep of run.reports) {
      if (!run.assignments[rep.id]?.personCode) {
        list.push({ report: rep, person: null });
      }
    }
    return list.map((item, idx) => {
      const prevCode = idx > 0 ? list[idx - 1].person?.code || '' : '#START#';
      const curCode = item.person?.code || '';
      return {
        rowNo: idx + 1,
        report: item.report,
        person: item.person,
        isGroupStart: idx > 0 && curCode !== prevCode,
      };
    });
  }, [run]);

  const filteredRows = useMemo(() => {
    if (!run) return [];
    const q = search.trim().toLowerCase();
    return orderedRows.filter(({ report, person }) => {
      const asg = run.assignments[report.id];
      if (picFilter !== 'ALL') {
        if (picFilter === 'UNASSIGNED' && person !== null) return false;
        if (picFilter !== 'UNASSIGNED' && person?.code !== picFilter) return false;
      }
      if (statusFilter === 'OK' && asg?.rowStatus !== 'OK') return false;
      if (statusFilter === 'ISSUES' && asg?.rowStatus === 'OK') return false;
      if (statusFilter === 'MANUAL' && asg?.type !== 'MANUAL') return false;
      if (statusFilter === 'FIXED' && asg?.type !== 'FIXED') return false;

      if (q) {
        return (
          report.id.toLowerCase().includes(q) ||
          report.site.toLowerCase().includes(q) ||
          report.radar.toLowerCase().includes(q) ||
          report.reportName.toLowerCase().includes(q) ||
          (person?.displayName.toLowerCase().includes(q) ?? false) ||
          report.remark.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [run, orderedRows, picFilter, statusFilter, search]);

  if (!run) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No Reporting List Generated</h2>
        <p className="mt-2 text-sm text-slate-600">
          Generate a shift reporting list to view, manually override PICs, and export the distribution list.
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

  const critCount = run.warnings.filter((w) => w.severity === 'CRITICAL').length;
  const warnCount = run.warnings.filter((w) => w.severity === 'WARNING').length;
  const lockedConflicts = run.warnings.filter((w) =>
    w.message.includes('LOCKED ASSIGNMENT CONFLICT')
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Final Reporting List ({run.shiftTitle})
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{formatDisplayDate(run.shiftDate)}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{run.totalReports}</span> reports
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{run.totalLoad.toFixed(2)}</span> total load
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{run.personnel.length}</span> positions
            <span className="mx-2" aria-hidden="true">·</span>
            <span className={critCount > 0 ? 'font-semibold text-red-700' : ''}>
              {critCount} critical
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className={warnCount > 0 ? 'font-semibold text-amber-700' : ''}>
              {warnCount} warnings
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Iterate Again
          </button>
          <button
            type="button"
            onClick={onResetAuto}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-amber-300 bg-amber-50/50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Auto
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {lockedConflicts.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 space-y-1"
        >
          <div className="font-semibold text-red-800">
            LOCKED ASSIGNMENT CONFLICT ({lockedConflicts.length})
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-red-800">
            {lockedConflicts.map((w) => (
              <li key={w.id}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(
              [
                ['ALL', 'All'],
                ['OK', 'OK'],
                ['ISSUES', 'Flagged'],
                ['MANUAL', 'Manual'],
                ['FIXED', 'Fixed'],
              ] as const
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
            aria-label="Filter by PIC"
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
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Report ID, site, radar, remark..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none sm:w-64"
        />
      </div>

      {/* Main Data Grid */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-3 py-2.5 text-right">No.</th>
                <th className="px-3 py-2.5">Deadline</th>
                <th className="px-3 py-2.5">Assigned Time</th>
                <th className="px-3 py-2.5">PIC (Edit to Override)</th>
                <th className="px-3 py-2.5">Position</th>
                <th className="px-3 py-2.5">Site</th>
                <th className="px-3 py-2.5">Radar</th>
                <th className="px-3 py-2.5">Report</th>
                <th className="px-3 py-2.5 text-right">Load</th>
                <th className="px-3 py-2.5">Remark</th>
                <th className="px-3 py-2.5">Additional Note</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Type</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map(({ rowNo, report, person, isGroupStart }) => {
                const asg = run.assignments[report.id];
                const isManual = asg?.type === 'MANUAL';
                const isFixed = asg?.type === 'FIXED';
                const assignedTimeStr =
                  run.effectiveMinPerLoad > 0 && person && report.loadVal > 0
                    ? minToText(asg.doneMin)
                    : '-';

                return (
                  <tr
                    key={report.id}
                    className={`hover:bg-slate-50 ${
                      isGroupStart ? 'border-t-2 border-slate-300' : 'border-t border-slate-100'
                    } ${isManual ? 'bg-amber-50/35' : isFixed ? 'bg-sky-50/35' : ''}`}
                  >
                    <td className="font-mono-num px-3 py-2 text-right text-slate-500">
                      {rowNo}
                    </td>
                    <td className="font-mono-num px-3 py-2 font-medium text-slate-900">
                      {minToText(report.deadlineMin)}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-slate-700">
                      {assignedTimeStr}
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={person?.code || ''}
                        disabled={isFixed}
                        title={
                          isFixed
                            ? 'Locked by Master Report (Assign To). Edit Assign To in Master Reports to change or set AUTO.'
                            : 'Select PIC to apply manual override'
                        }
                        onChange={(e) => {
                          if (!isFixed && e.target.value) {
                            onOverridePic(report.id, e.target.value);
                          }
                        }}
                        aria-label={`Assign PIC for ${report.id}`}
                        className={`w-full min-w-[140px] rounded border px-2 py-1 text-xs font-medium focus:border-[#0F4C81] focus:outline-none ${
                          isManual
                            ? 'border-amber-400 bg-amber-50 text-amber-950 font-semibold'
                            : isFixed
                            ? 'border-sky-300 bg-sky-50 text-[#0F4C81] font-semibold cursor-not-allowed'
                            : 'border-slate-200 bg-amber-50/30 text-slate-900'
                        }`}
                      >
                        {!person && <option value="">-- Unassigned --</option>}
                        {run.personnel.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.displayName}{isFixed && p.code === person?.code ? ' (Locked)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="font-mono-num px-3 py-2 font-medium text-slate-700">
                      {person?.code || '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-800 whitespace-nowrap">{report.site}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{report.radar}</td>
                    <td className="px-3 py-2 text-slate-700">{report.reportName}</td>
                    <td className="font-mono-num px-3 py-2 text-right font-medium text-slate-900">
                      {report.loadVal.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{report.remark || '-'}</td>
                    <td className="px-3 py-2 text-slate-500">{report.additionalNote || '-'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusLabel value={asg?.rowStatus || 'UNASSIGNED'} />
                    </td>
                    <td className="font-mono-num px-3 py-2 text-slate-500">{report.id}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusLabel value={asg?.type || 'AUTO'} />
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={14} className="px-4 py-10 text-center text-xs text-slate-500">
                    No reports match the selected filters.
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
