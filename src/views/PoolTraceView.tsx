import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { formatDisplayDate, minToText } from '../engine/timeUtils';
import { GeneratedRun } from '../types/reporting';

interface PoolTraceViewProps {
  run: GeneratedRun | null;
  onGenerate: () => void;
}

export const PoolTraceView: React.FC<PoolTraceViewProps> = ({ run, onGenerate }) => {
  const [subTab, setSubTab] = useState<'pool' | 'assign'>('pool');

  if (!run) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No Active Report Pool</h2>
        <p className="mt-2 text-sm text-slate-600">
          Generate a reporting list to inspect the filtered report pool and intermediate assignment scores.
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Report Pool & Assignment Trace
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span>{run.shiftTitle}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{formatDisplayDate(run.shiftDate)}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{run.totalReports}</span> due reports
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono-num">{run.totalLoad.toFixed(2)}</span> load
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('pool')}
            className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'pool' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Report Pool
          </button>
          <button
            type="button"
            onClick={() => setSubTab('assign')}
            className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'assign' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Assignment & Snapshot
          </button>
        </div>
      </div>

      {subTab === 'pool' ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <TopScrollContainer>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-3 py-2.5">Report_ID</th>
                  <th className="px-3 py-2.5">Site</th>
                  <th className="px-3 py-2.5">Radar</th>
                  <th className="px-3 py-2.5">Report_Name</th>
                  <th className="px-3 py-2.5">Deadline</th>
                  <th className="px-3 py-2.5 text-right">Load</th>
                  <th className="px-3 py-2.5">Preferred_Role</th>
                  <th className="px-3 py-2.5">Frequency</th>
                  <th className="px-3 py-2.5">Remark</th>
                  <th className="px-3 py-2.5">Additional_Note</th>
                  <th className="px-3 py-2.5">Assign_To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {run.reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="font-mono-num px-3 py-2 font-semibold text-slate-900">{r.id}</td>
                    <td className="px-3 py-2 text-slate-800">{r.site}</td>
                    <td className="px-3 py-2 text-slate-700">{r.radar}</td>
                    <td className="px-3 py-2 text-slate-700">{r.reportName}</td>
                    <td className="font-mono-num px-3 py-2 text-slate-900">{minToText(r.deadlineMin)}</td>
                    <td className="font-mono-num px-3 py-2 text-right font-medium text-slate-900">
                      {r.loadVal.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{r.prefTxt || '-'}</td>
                    <td className="px-3 py-2 text-slate-600">{r.frequency}</td>
                    <td className="px-3 py-2 text-slate-600">{r.remark || '-'}</td>
                    <td className="px-3 py-2 text-slate-500">{r.additionalNote || '-'}</td>
                    <td className="font-mono-num px-3 py-2 text-slate-700">{r.fixedTo || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopScrollContainer>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Intermediate Assignment Table (Sorted by Deadline)
              </h2>
            </div>
            <TopScrollContainer>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="px-3 py-2.5">Report_ID</th>
                    <th className="px-3 py-2.5">Site / Radar</th>
                    <th className="px-3 py-2.5">Deadline</th>
                    <th className="px-3 py-2.5 text-right">Load</th>
                    <th className="px-3 py-2.5">Pref Role</th>
                    <th className="px-3 py-2.5 text-right">Priority</th>
                    <th className="px-3 py-2.5">Assigned PIC</th>
                    <th className="px-3 py-2.5">Code</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5 text-right">Score Cost</th>
                    <th className="px-3 py-2.5 text-right">Hard Score</th>
                    <th className="px-3 py-2.5">Hard?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {run.reports.map((r) => {
                    const asg = run.assignments[r.id];
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="font-mono-num px-3 py-2 font-semibold text-slate-900">{r.id}</td>
                        <td className="px-3 py-2 text-slate-700">{r.site} · {r.radar}</td>
                        <td className="font-mono-num px-3 py-2 text-slate-900">{minToText(r.deadlineMin)}</td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-900">
                          {r.loadVal.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{r.prefTxt || '-'}</td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-600">{r.prefWeight}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{asg?.personName || '-'}</td>
                        <td className="font-mono-num px-3 py-2 text-slate-600">{asg?.personCode || '-'}</td>
                        <td className="px-3 py-2"><StatusLabel value={asg?.type || 'AUTO'} /></td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-800">
                          {asg?.score.toFixed(2)}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-600">
                          {r.hardScore > 0 ? r.hardScore.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{r.isHard ? 'Yes' : 'No'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TopScrollContainer>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Positions on Duty Snapshot
              </h2>
            </div>
            <TopScrollContainer>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="px-3 py-2.5">Code</th>
                    <th className="px-3 py-2.5">PIC</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5 text-right">Max_Load</th>
                    <th className="px-3 py-2.5 text-right">Assigned_Load</th>
                    <th className="px-3 py-2.5">Start_Time</th>
                    <th className="px-3 py-2.5">Max_End_Time</th>
                    <th className="px-3 py-2.5">Group</th>
                    <th className="px-3 py-2.5 text-right">Load_Bias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {run.personWorkloads.map((pw, i) => {
                    const wp = run.personnel[i];
                    return (
                      <tr key={pw.code} className="hover:bg-slate-50/70">
                        <td className="font-mono-num px-3 py-2 font-semibold text-slate-900">{pw.code}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{pw.displayName}</td>
                        <td className="font-mono-num px-3 py-2 text-slate-600">{pw.role}</td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-700">{pw.maxLoad.toFixed(2)}</td>
                        <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                          {pw.assignedLoad.toFixed(2)}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-slate-700">{minToText(wp.startMin)}</td>
                        <td className="font-mono-num px-3 py-2 text-slate-700">
                          {wp.endMin > 0 ? minToText(wp.endMin) : '-'}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{pw.group}</td>
                        <td className="font-mono-num px-3 py-2 text-right text-slate-600">{wp.loadBias}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TopScrollContainer>
          </div>
        </div>
      )}
    </div>
  );
};
