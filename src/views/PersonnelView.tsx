import React, { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { getRoleDefaultMax } from '../engine/scheduler';
import { MatrixSummary, PersonnelPosition, RoleType, SystemSettings } from '../types/reporting';

interface PersonnelViewProps {
  personnel: PersonnelPosition[];
  settings: SystemSettings;
  matrixSummary: MatrixSummary;
  onUpdate: (personnel: PersonnelPosition[]) => void;
  onRefreshRoster: () => void;
}

export const PersonnelView: React.FC<PersonnelViewProps> = ({
  personnel,
  settings,
  matrixSummary,
  onUpdate,
  onRefreshRoster,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [newPos, setNewPos] = useState<PersonnelPosition>({
    code: '',
    positionName: '',
    group: 'Office Day',
    type: 'OD',
    maxLoadOverride: null,
    active: true,
    startTime: '07:00',
    maxEndTime: '15:00',
    loadBias: 0,
  });

  const updateField = <K extends keyof PersonnelPosition>(
    idx: number,
    key: K,
    val: PersonnelPosition[K]
  ) => {
    onUpdate(personnel.map((p, i) => (i === idx ? { ...p, [key]: val } : p)));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPos.code.trim()) return;
    onUpdate([...personnel, { ...newPos, code: newPos.code.trim() }]);
    setNewPos({
      code: '',
      positionName: '',
      group: 'Office Day',
      type: 'OD',
      maxLoadOverride: null,
      active: true,
      startTime: '07:00',
      maxEndTime: '15:00',
      loadBias: 0,
    });
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Personnel & Positions
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            <span className="font-mono-num">{personnel.length}</span> positions · Default Max_Load scales by{' '}
            <span className="font-mono-num">{matrixSummary.loadScaleApplied.toFixed(3)}×</span> unless overridden.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshRoster}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync to Roster
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Position
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-xs font-semibold text-slate-900">New Position</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <input
              type="text"
              required
              placeholder="Code (e.g. OD10)"
              value={newPos.code}
              onChange={(e) => setNewPos({ ...newPos, code: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Position Name"
              value={newPos.positionName}
              onChange={(e) => setNewPos({ ...newPos, positionName: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Group"
              value={newPos.group}
              onChange={(e) => setNewPos({ ...newPos, group: e.target.value })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={newPos.type}
              onChange={(e) => setNewPos({ ...newPos, type: e.target.value as RoleType })}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="SHIFT">SHIFT</option>
              <option value="OD">OD</option>
              <option value="HYBRID">HYBRID</option>
              <option value="MIDDAY">MIDDAY</option>
              <option value="SPECIAL">SPECIAL</option>
            </select>
            <input
              type="number"
              step="0.1"
              placeholder="Max Load (Auto)"
              value={newPos.maxLoadOverride ?? ''}
              onChange={(e) =>
                setNewPos({
                  ...newPos,
                  maxLoadOverride: e.target.value === '' ? null : parseFloat(e.target.value),
                })
              }
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="time"
              value={newPos.startTime}
              onChange={(e) => setNewPos({ ...newPos, startTime: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="time"
              value={newPos.maxEndTime}
              onChange={(e) => setNewPos({ ...newPos, maxEndTime: e.target.value })}
              className="font-mono-num rounded border border-slate-300 px-2.5 py-1.5 text-xs"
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
                className="whitespace-nowrap rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Position_Name</th>
                <th className="px-3 py-2.5">Group</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5 text-right">Max_Load (Blank = Auto)</th>
                <th className="px-3 py-2.5 text-right">Effective Max</th>
                <th className="px-3 py-2.5">Start_Time</th>
                <th className="px-3 py-2.5">Max_End_Time</th>
                <th className="px-3 py-2.5 text-right">Load_Bias</th>
                <th className="px-3 py-2.5">Active</th>
                <th className="px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {personnel.map((pos, idx) => {
                const autoMax = getRoleDefaultMax(pos.type, settings, matrixSummary.loadScaleApplied);
                const effMax =
                  pos.maxLoadOverride !== null && pos.maxLoadOverride > 0
                    ? pos.maxLoadOverride
                    : autoMax;

                return (
                  <tr key={`${pos.code}-${idx}`} className={`hover:bg-slate-50/80 ${!pos.active ? 'opacity-55' : ''}`}>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={pos.code}
                        onChange={(e) => updateField(idx, 'code', e.target.value)}
                        className="font-mono-num w-16 rounded border border-transparent px-1.5 py-1 font-semibold text-slate-900 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={pos.positionName}
                        onChange={(e) => updateField(idx, 'positionName', e.target.value)}
                        className="w-40 rounded border border-transparent px-1.5 py-1 text-slate-800 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={pos.group}
                        onChange={(e) => updateField(idx, 'group', e.target.value)}
                        className="w-32 rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-300 focus:border-[#0F4C81] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={pos.type}
                        onChange={(e) => updateField(idx, 'type', e.target.value as RoleType)}
                        className="font-mono-num rounded border border-slate-200 bg-white px-2 py-1 text-slate-800 focus:border-[#0F4C81] focus:outline-none"
                      >
                        <option value="SHIFT">SHIFT</option>
                        <option value="OD">OD</option>
                        <option value="HYBRID">HYBRID</option>
                        <option value="MIDDAY">MIDDAY</option>
                        <option value="SPECIAL">SPECIAL</option>
                      </select>
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder={autoMax.toFixed(2)}
                        value={pos.maxLoadOverride ?? ''}
                        onChange={(e) =>
                          updateField(
                            idx,
                            'maxLoadOverride',
                            e.target.value === '' ? null : parseFloat(e.target.value)
                          )
                        }
                        className="font-mono-num w-24 rounded border border-slate-200 bg-white px-2 py-1 text-right text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </td>
                    <td className="font-mono-num px-3 py-2 text-right font-semibold text-[#0F4C81]">
                      {effMax.toFixed(2)}
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="time"
                        value={pos.startTime}
                        onChange={(e) => updateField(idx, 'startTime', e.target.value)}
                        className="font-mono-num rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-800 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="time"
                        value={pos.maxEndTime}
                        onChange={(e) => updateField(idx, 'maxEndTime', e.target.value)}
                        className="font-mono-num rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-800 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="1"
                        value={pos.loadBias}
                        onChange={(e) =>
                          updateField(idx, 'loadBias', parseFloat(e.target.value) || 0)
                        }
                        className="font-mono-num w-16 rounded border border-slate-200 bg-white px-2 py-1 text-right text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <button
                        type="button"
                        onClick={() => updateField(idx, 'active', !pos.active)}
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          pos.active
                            ? 'text-emerald-700 hover:bg-emerald-50'
                            : 'text-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        {pos.active ? 'Yes' : 'No'}
                      </button>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => onUpdate(personnel.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${pos.code}`}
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
    </div>
  );
};
