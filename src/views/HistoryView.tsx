import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileUp, Plus, Trash2 } from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { TsvImportModal } from '../components/TsvImportModal';
import { computeHistoryRowScores } from '../engine/matrix';
import { parseHistoryTsv } from '../engine/tsvImporter';
import {
  HistoryEntry,
  HistoryReportType,
  HistoryStatus,
  MatrixSettings,
} from '../types/reporting';

interface HistoryViewProps {
  history: HistoryEntry[];
  matrixSettings: MatrixSettings;
  onUpdate: (history: HistoryEntry[]) => void;
  onNotify?: (tone: 'info' | 'success' | 'warning', message: string) => void;
}

const PAGE_SIZE = 100;

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  matrixSettings,
  onUpdate,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [newEntry, setNewEntry] = useState<Omit<HistoryEntry, 'uid'>>({
    date: new Date().toISOString().slice(0, 10),
    shift: 'Day',
    position: 'OD1',
    site: 'Site A',
    sensor: 'Radar 1',
    start: '08:00',
    finished: '08:20',
    timeOverrideMin: null,
    emailSent: '08:22',
    reportType: 'Daily',
    status: 'Done',
    eventTrend: 1,
    connection: 'Good',
    difficulty: 1,
    remark: 'TARP 1 - No significant event',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...history].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (!q) return list;
    return list.filter(
      (h) =>
        h.date.includes(q) ||
        h.site.toLowerCase().includes(q) ||
        h.sensor.toLowerCase().includes(q) ||
        h.position.toLowerCase().includes(q) ||
        h.remark.toLowerCase().includes(q)
    );
  }, [history, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [search]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const rangeStart = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, filtered.length);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const uid = `H-${Date.now()}`;
    onUpdate([...history, { uid, ...newEntry }]);
    setShowAdd(false);
  };

  const updateRow = <K extends keyof HistoryEntry>(
    uid: string,
    key: K,
    value: HistoryEntry[K]
  ) => {
    onUpdate(history.map((h) => (h.uid === uid ? { ...h, [key]: value } : h)));
  };

  const handleImportApply = (raw: string, mode: 'replace' | 'merge') => {
    const prefix = mode === 'replace' ? 'H' : `H-${Date.now()}`;
    const { entries, skipped } = parseHistoryTsv(raw, prefix);
    if (entries.length === 0) return;

    if (mode === 'replace') {
      onUpdate(entries);
      setPage(1);
      onNotify?.(
        'success',
        `Imported ${entries.length.toLocaleString()} history rows (replaced existing${skipped ? `, ${skipped} skipped` : ''}).`
      );
    } else {
      onUpdate([...entries, ...history]);
      setPage(1);
      onNotify?.(
        'success',
        `Appended ${entries.length.toLocaleString()} history rows${skipped ? ` (${skipped} skipped)` : ''}.`
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Report Execution History
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{history.length.toLocaleString()}</span> records · Site + Sensor + Report Type + Time (Min) + Remark feed into the 3-Factor Load Matrix (Radar Type, Time of Creation, Remark Type).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileUp className="h-3.5 w-3.5 text-[#0F4C81]" />
            Import TXT / TSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <Plus className="h-3.5 w-3.5" />
            Log History Row
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-xs font-semibold text-slate-900">New History Entry</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <input
              type="date"
              required
              value={newEntry.date}
              onChange={(e) => setNewEntry({ ...newEntry, date: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <select
              value={newEntry.shift}
              onChange={(e) => setNewEntry({ ...newEntry, shift: e.target.value as 'Day' | 'Night' })}
              className="rounded border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="Day">Day</option>
              <option value="Night">Night</option>
            </select>
            <input
              type="text"
              required
              placeholder="Position"
              value={newEntry.position}
              onChange={(e) => setNewEntry({ ...newEntry, position: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Site"
              value={newEntry.site}
              onChange={(e) => setNewEntry({ ...newEntry, site: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Sensor / Radar"
              value={newEntry.sensor}
              onChange={(e) => setNewEntry({ ...newEntry, sensor: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="time"
              value={newEntry.start}
              onChange={(e) => setNewEntry({ ...newEntry, start: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="time"
              value={newEntry.finished}
              onChange={(e) => setNewEntry({ ...newEntry, finished: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <select
              value={newEntry.reportType}
              onChange={(e) => setNewEntry({ ...newEntry, reportType: e.target.value as HistoryReportType })}
              className="rounded border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Biweekly">Biweekly</option>
              <option value="Others">Others</option>
            </select>
            <select
              value={newEntry.status}
              onChange={(e) => setNewEntry({ ...newEntry, status: e.target.value as HistoryStatus })}
              className="rounded border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="Done">Done</option>
              <option value="Unable">Unable</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Time (min)"
              value={newEntry.timeOverrideMin ?? ''}
              onChange={(e) => {
                const v = e.target.value.trim();
                const parsed = v === '' ? null : Number.parseFloat(v);
                setNewEntry({
                  ...newEntry,
                  timeOverrideMin: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
                });
              }}
              className="font-mono-num rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Remark (e.g. No DQP Check / Deformation trend)"
              value={newEntry.remark}
              onChange={(e) => setNewEntry({ ...newEntry, remark: e.target.value })}
              className="col-span-2 rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="whitespace-nowrap rounded bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68]"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="whitespace-nowrap rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-slate-600">
          Showing <span className="font-mono-num font-semibold">{rangeStart.toLocaleString()}</span>–
          <span className="font-mono-num font-semibold">{rangeEnd.toLocaleString()}</span> of{' '}
          <span className="font-mono-num font-semibold">{filtered.length.toLocaleString()}</span> matching rows
          {filtered.length !== history.length ? (
            <> (<span className="font-mono-num">{history.length.toLocaleString()}</span> total)</>
          ) : null}
          {' '}· newest first
        </span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter date, site, sensor, position, remark..."
          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0F4C81] focus:outline-none sm:w-72"
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-2.5 py-2.5">Date</th>
                <th className="px-2.5 py-2.5">Shift</th>
                <th className="px-2.5 py-2.5">Pos</th>
                <th className="px-2.5 py-2.5">Site</th>
                <th className="px-2.5 py-2.5">Sensor</th>
                <th className="px-2.5 py-2.5">Radar Type</th>
                <th className="px-2.5 py-2.5 text-right">Radar Score</th>
                <th className="px-2.5 py-2.5">Start</th>
                <th className="px-2.5 py-2.5">Finished</th>
                <th className="px-2.5 py-2.5 text-right">Time (Min)</th>
                <th className="px-2.5 py-2.5">Type</th>
                <th className="px-2.5 py-2.5">Status</th>
                <th className="px-2.5 py-2.5">Remark Type</th>
                <th className="px-2.5 py-2.5 text-right">Remark Score</th>
                <th className="px-2.5 py-2.5">Remark</th>
                <th className="px-2.5 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.map((h) => {
                const sc = computeHistoryRowScores(h, matrixSettings);
                return (
                  <tr key={h.uid} className="hover:bg-slate-50/80">
                    <td className="font-mono-num px-2.5 py-2 text-slate-800 whitespace-nowrap">{h.date}</td>
                    <td className="px-2.5 py-2 text-slate-700">{h.shift}</td>
                    <td className="font-mono-num px-2.5 py-2 font-medium text-slate-900">{h.position || '-'}</td>
                    <td className="px-2.5 py-2 text-slate-800 whitespace-nowrap">{h.site}</td>
                    <td className="px-2.5 py-2 text-slate-700 whitespace-nowrap">{h.sensor}</td>
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          sc.radarCategory === 'XT'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-sky-50 text-[#0F4C81]'
                        }`}
                      >
                        {sc.radarCategory}
                      </span>
                    </td>
                    <td className="font-mono-num px-2.5 py-2 text-right font-medium text-slate-800">
                      {sc.radarScore.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-2.5 py-2 text-slate-700">{h.start || '-'}</td>
                    <td className="font-mono-num px-2.5 py-2 text-slate-700">{h.finished || '-'}</td>
                    <td className="font-mono-num px-2.5 py-2 text-right font-medium text-slate-900">
                      {sc.timeMin !== null ? sc.timeMin.toFixed(1) : '-'}
                    </td>
                    <td className="px-2.5 py-2 text-slate-700">{h.reportType || '-'}</td>
                    <td className="px-2.5 py-1.5">
                      <select
                        value={h.status}
                        onChange={(e) => updateRow(h.uid, 'status', e.target.value as HistoryStatus)}
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs"
                      >
                        <option value="Done">Done</option>
                        <option value="Unable">Unable</option>
                      </select>
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          sc.remarkCategory === 'No DQP Check'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {sc.remarkCategory}
                      </span>
                    </td>
                    <td className="font-mono-num px-2.5 py-2 text-right font-medium text-slate-800">
                      {sc.remarkScore.toFixed(2)}
                    </td>
                    <td className="px-2.5 py-2 text-slate-600 max-w-xs truncate" title={h.remark}>
                      {h.remark || '-'}
                    </td>
                    <td className="px-2.5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onUpdate(history.filter((item) => item.uid !== h.uid))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Delete history row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={16} className="px-4 py-8 text-center text-xs text-slate-500">
                    No history rows match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TopScrollContainer>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            <span>
              Page <span className="font-mono-num font-semibold text-slate-900">{page}</span> of{' '}
              <span className="font-mono-num font-semibold text-slate-900">{totalPages}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(1)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                First
              </button>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(totalPages)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>

      <TsvImportModal
        open={showImport}
        title="Import History Log (.txt / .tsv)"
        subtitle="Upload an Excel tab-separated export of 09_HISTORY or paste rows directly."
        placeholder={'Date\tShift\tPosition\tSite\tSensor\tStart\tFinished\tTime_of_Creation_Min\tEmail_Sent\tReport_Type\tStatus\tEvent_Trend\tConnection\tDifficulty\tRemark\n9/10/2026\tDay\tSR1\tKimberley\tSSR449SARx\t09/10/2026 15:17:16\t09/10/2026 15:43:10\t25.9\t9/10/2026 16:19\tDaily\tDone\t2\tGood\t2\tLinear deformation trend'}
        mergeLabel="Prepend / Append to existing"
        onPreview={(raw) => {
          const { entries, skipped } = parseHistoryTsv(raw);
          const dates = entries.map((e) => e.date).sort();
          const summary =
            dates.length > 0 ? `${dates[0]} to ${dates[dates.length - 1]}` : '';
          return { validCount: entries.length, skippedCount: skipped, summary };
        }}
        onApply={handleImportApply}
        onClose={() => setShowImport(false)}
      />
    </div>
  );
};

