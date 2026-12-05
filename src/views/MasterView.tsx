import React, { useMemo, useState } from 'react';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { TsvImportModal } from '../components/TsvImportModal';
import { parseMasterReportTsv } from '../engine/tsvImporter';
import {
  FrequencyType,
  MasterReport,
  PersonnelPosition,
  RosterEntry,
} from '../types/reporting';

interface MasterViewProps {
  reports: MasterReport[];
  personnel: PersonnelPosition[];
  roster: RosterEntry[];
  onUpdate: (reports: MasterReport[]) => void;
  onNotify?: (tone: 'info' | 'success' | 'warning', message: string) => void;
}

export const MasterView: React.FC<MasterViewProps> = ({
  reports,
  personnel,
  roster,
  onUpdate,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState<'ALL' | 'YES' | 'NO'>('ALL');
  const [showImport, setShowImport] = useState(false);
  const [newRow, setNewRow] = useState<MasterReport>({
    id: '',
    site: '',
    radar: '',
    reportName: 'Daily Report',
    frequency: 'Daily',
    scheduleDetail: 'Every Day',
    deadline: '10:00',
    load: 1,
    preferredRole: 'OD',
    rolePriority: null,
    assignTo: '',
    remark: '',
    additionalNote: '',
    active: true,
  });
  const [showAdd, setShowAdd] = useState(false);

  const picOptions = useMemo(() => {
    const rosterByCode = new Map<string, RosterEntry>();
    for (const r of roster) {
      if (r.code.trim()) rosterByCode.set(r.code.trim().toUpperCase(), r);
    }
    const seen = new Set<string>();
    const opts: Array<{ code: string; label: string }> = [];
    for (const p of personnel) {
      const code = p.code.trim();
      if (!code || seen.has(code.toUpperCase())) continue;
      seen.add(code.toUpperCase());
      const rEntry = rosterByCode.get(code.toUpperCase());
      const shiftNames = [rEntry?.dayName?.trim(), rEntry?.nightName?.trim()]
        .filter(Boolean)
        .join(' / ');
      const suffix = shiftNames ? ` (${shiftNames})` : p.positionName ? ` — ${p.positionName}` : '';
      const inactiveTag = p.active ? '' : ' [Inactive]';
      opts.push({ code, label: `${code}${suffix}${inactiveTag}` });
    }
    return opts;
  }, [personnel, roster]);

  const knownCodesUpper = useMemo(
    () => new Set(picOptions.map((o) => o.code.toUpperCase())),
    [picOptions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (activeOnly === 'YES' && !r.active) return false;
      if (activeOnly === 'NO' && r.active) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.site.toLowerCase().includes(q) ||
        r.radar.toLowerCase().includes(q) ||
        r.reportName.toLowerCase().includes(q) ||
        r.scheduleDetail.toLowerCase().includes(q) ||
        r.preferredRole.toLowerCase().includes(q) ||
        r.assignTo.toLowerCase().includes(q)
      );
    });
  }, [reports, search, activeOnly]);

  const updateField = <K extends keyof MasterReport>(
    idxInMaster: number,
    key: K,
    val: MasterReport[K]
  ) => {
    onUpdate(reports.map((r, i) => (i === idxInMaster ? { ...r, [key]: val } : r)));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const id = newRow.id.trim() || `R${String(reports.length + 1).padStart(3, '0')}`;
    onUpdate([...reports, { ...newRow, id }]);
    setNewRow({
      id: '',
      site: '',
      radar: '',
      reportName: 'Daily Report',
      frequency: 'Daily',
      scheduleDetail: 'Every Day',
      deadline: '10:00',
      load: 1,
      preferredRole: 'OD',
      rolePriority: null,
      assignTo: '',
      remark: '',
      additionalNote: '',
      active: true,
    });
    setShowAdd(false);
  };

  const activeCount = reports.filter((r) => r.active).length;

  const handleImportApply = (raw: string, mode: 'replace' | 'merge') => {
    const { reports: parsed, skipped } = parseMasterReportTsv(raw);
    if (parsed.length === 0) return;

    if (mode === 'replace') {
      onUpdate(parsed);
      onNotify?.(
        'success',
        `Imported ${parsed.length} master reports (replaced existing${skipped ? `, ${skipped} skipped` : ''}). Press Generate List to apply.`
      );
      return;
    }

    const byId = new Map<string, MasterReport>();
    for (const r of parsed) {
      byId.set(r.id.toUpperCase(), r);
    }
    const merged: MasterReport[] = [];
    const seen = new Set<string>();
    for (const existing of reports) {
      const k = existing.id.toUpperCase();
      if (byId.has(k)) {
        merged.push(byId.get(k)!);
        seen.add(k);
      } else {
        merged.push(existing);
      }
    }
    for (const r of parsed) {
      if (!seen.has(r.id.toUpperCase())) {
        merged.push(r);
      }
    }
    onUpdate(merged);
    onNotify?.(
      'success',
      `Merged ${parsed.length} master reports into workspace (${merged.length} total${skipped ? `, ${skipped} skipped` : ''}).`
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Master Reports
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{reports.length}</span> total reports ·{' '}
            <span className="font-mono-num">{activeCount}</span> active · Edit inline and press Generate Reporting List to apply changes.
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
            Add Report
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
        >
          <h2 className="text-xs font-semibold text-slate-900">New Master Report</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <input
              type="text"
              placeholder="Report_ID (e.g. R036)"
              value={newRow.id}
              onChange={(e) => setNewRow({ ...newRow, id: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Site"
              value={newRow.site}
              onChange={(e) => setNewRow({ ...newRow, site: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Radar"
              value={newRow.radar}
              onChange={(e) => setNewRow({ ...newRow, radar: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Report Name"
              value={newRow.reportName}
              onChange={(e) => setNewRow({ ...newRow, reportName: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={newRow.frequency}
              onChange={(e) => setNewRow({ ...newRow, frequency: e.target.value as FrequencyType })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Biweekly">Biweekly</option>
            </select>
            <input
              type="text"
              placeholder="Schedule Detail"
              value={newRow.scheduleDetail}
              onChange={(e) => setNewRow({ ...newRow, scheduleDetail: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="time"
              value={newRow.deadline}
              onChange={(e) => setNewRow({ ...newRow, deadline: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Load"
              value={newRow.load}
              onChange={(e) => setNewRow({ ...newRow, load: parseFloat(e.target.value) || 0 })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Pref Role (OD/Shift/SR1)"
              value={newRow.preferredRole}
              onChange={(e) => setNewRow({ ...newRow, preferredRole: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.5"
              min="0"
              placeholder="Role Priority"
              value={newRow.rolePriority ?? ''}
              onChange={(e) =>
                setNewRow({
                  ...newRow,
                  rolePriority: e.target.value === '' ? null : parseFloat(e.target.value),
                })
              }
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              aria-label="Assign To for new report"
              value={newRow.assignTo}
              onChange={(e) => setNewRow({ ...newRow, assignTo: e.target.value })}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="">AUTO</option>
              {picOptions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Remark"
              value={newRow.remark}
              onChange={(e) => setNewRow({ ...newRow, remark: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Additional Note"
              value={newRow.additionalNote}
              onChange={(e) => setNewRow({ ...newRow, additionalNote: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="whitespace-nowrap rounded bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68]"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="whitespace-nowrap rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['ALL', 'YES', 'NO'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setActiveOnly(st)}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                activeOnly === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'ALL' ? 'All' : st === 'YES' ? 'Active' : 'Inactive'}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ID, site, radar, schedule..."
          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0F4C81] focus:outline-none sm:w-64"
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-2.5 py-2.5">ID</th>
                <th className="px-2.5 py-2.5">Site</th>
                <th className="px-2.5 py-2.5">Radar</th>
                <th className="px-2.5 py-2.5">Report Name</th>
                <th className="px-2.5 py-2.5">Frequency</th>
                <th className="px-2.5 py-2.5">Schedule Detail</th>
                <th className="px-2.5 py-2.5">Deadline</th>
                <th className="px-2.5 py-2.5 text-right">Load</th>
                <th className="px-2.5 py-2.5">Pref Role</th>
                <th className="px-2.5 py-2.5 text-right">Prio</th>
                <th className="px-2.5 py-2.5">Assign_To</th>
                <th className="px-2.5 py-2.5">Remark</th>
                <th className="px-2.5 py-2.5">Additional Note</th>
                <th className="px-2.5 py-2.5">Active</th>
                <th className="px-2.5 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((rep) => {
                const realIdx = reports.indexOf(rep);
                return (
                  <tr
                    key={`${rep.id}-${realIdx}`}
                    className={`hover:bg-slate-50/80 ${!rep.active ? 'opacity-55' : ''}`}
                  >
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.id}
                        onChange={(e) => updateField(realIdx, 'id', e.target.value)}
                        className="font-mono-num w-16 rounded border border-transparent px-1.5 py-1 font-semibold text-slate-900 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.site}
                        onChange={(e) => updateField(realIdx, 'site', e.target.value)}
                        className="w-40 rounded border border-transparent px-1.5 py-1 text-slate-800 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.radar}
                        onChange={(e) => updateField(realIdx, 'radar', e.target.value)}
                        className="w-28 rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.reportName}
                        onChange={(e) => updateField(realIdx, 'reportName', e.target.value)}
                        className="w-36 rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={rep.frequency}
                        onChange={(e) =>
                          updateField(realIdx, 'frequency', e.target.value as FrequencyType)
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-700 focus:border-[#0F4C81] focus:outline-none"
                      >
                        <option value="Daily">Daily</option>
                        <option value="Weekly">Weekly</option>
                        <option value="Biweekly">Biweekly</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.scheduleDetail}
                        onChange={(e) => updateField(realIdx, 'scheduleDetail', e.target.value)}
                        className="w-40 rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="time"
                        value={rep.deadline}
                        onChange={(e) => updateField(realIdx, 'deadline', e.target.value)}
                        className="font-mono-num rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={rep.load}
                        onChange={(e) =>
                          updateField(realIdx, 'load', parseFloat(e.target.value) || 0)
                        }
                        className="font-mono-num w-14 rounded border border-transparent px-1.5 py-1 text-right text-slate-900 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.preferredRole}
                        onChange={(e) => updateField(realIdx, 'preferredRole', e.target.value)}
                        className="w-20 rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="1"
                        value={rep.rolePriority ?? ''}
                        onChange={(e) =>
                          updateField(
                            realIdx,
                            'rolePriority',
                            e.target.value === '' ? null : parseFloat(e.target.value)
                          )
                        }
                        className="font-mono-num w-12 rounded border border-transparent px-1.5 py-1 text-right text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        aria-label={`Assign To for ${rep.id}`}
                        value={rep.assignTo}
                        onChange={(e) => updateField(realIdx, 'assignTo', e.target.value)}
                        className={`w-36 rounded border px-1.5 py-1 text-xs focus:border-[#0F4C81] focus:outline-none ${
                          rep.assignTo.trim()
                            ? 'border-sky-300 bg-sky-50 font-semibold text-[#0F4C81]'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <option value="">AUTO</option>
                        {picOptions.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                        {rep.assignTo.trim() &&
                          !knownCodesUpper.has(rep.assignTo.trim().toUpperCase()) && (
                            <option value={rep.assignTo.trim()}>
                              {rep.assignTo.trim()} (Unavailable)
                            </option>
                          )}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.remark}
                        onChange={(e) => updateField(realIdx, 'remark', e.target.value)}
                        className="w-40 rounded border border-transparent px-1.5 py-1 text-slate-600 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rep.additionalNote}
                        onChange={(e) => updateField(realIdx, 'additionalNote', e.target.value)}
                        className="w-44 rounded border border-transparent px-1.5 py-1 text-slate-500 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => updateField(realIdx, 'active', !rep.active)}
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          rep.active
                            ? 'text-emerald-700 hover:bg-emerald-50'
                            : 'text-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        {rep.active ? 'Yes' : 'No'}
                      </button>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => onUpdate(reports.filter((_, i) => i !== realIdx))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${rep.id}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TopScrollContainer>
      </div>

      <TsvImportModal
        open={showImport}
        title="Import Master Reports (.txt / .tsv)"
        subtitle="Upload a tab-separated export of 01_MASTER_REPORT (with or without header row) or paste rows directly from Excel."
        placeholder={'R001\tPAMA KIDECO\tSSR342XT\tDaily Summary Report\tDaily\tEvery Day\t9:30\t1\tSR1\t3\t\tRemark\tAdditional Note\tYes'}
        mergeLabel="Merge by Report_ID"
        onPreview={(raw) => {
          const { reports: parsed, skipped } = parseMasterReportTsv(raw);
          const active = parsed.filter((r) => r.active).length;
          return {
            validCount: parsed.length,
            skippedCount: skipped,
            summary: parsed.length > 0 ? `${active} active` : '',
          };
        }}
        onApply={handleImportApply}
        onClose={() => setShowImport(false)}
      />
    </div>
  );
};
