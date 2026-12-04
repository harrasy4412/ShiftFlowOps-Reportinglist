import React, { useRef } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { DEFAULT_SETTINGS, SETTING_DESCRIPTIONS } from '../data/seedData';
import { SystemSettings } from '../types/reporting';

interface SettingsViewProps {
  settings: SystemSettings;
  onUpdate: (s: SystemSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => void;
  onRequestResetWorkspace: () => void;
}

const SETTING_ORDER: Array<keyof SystemSettings> = [
  'SHIFT_MAX_LOAD',
  'OD_MAX_LOAD',
  'HYBRID_MAX_LOAD',
  'MIDDAY_MAX_LOAD',
  'DAY_START_TIME',
  'NIGHT_START_TIME',
  'BIWEEKLY_REFERENCE_DATE',
  'ROLE_PENALTY',
  'MINUTES_PER_LOAD',
  'DEADLINE_WINDOW_MIN',
  'W_TOTAL',
  'W_DEADLINE',
  'W_COUNT',
  'CONT_PENALTY',
  'CAP_PENALTY',
  'DEADLINE_PENALTY',
  'REBALANCE_MAX_PASSES',
  'WARN_UTIL_PCT',
  'CONC_WARN_LOAD',
  'EARLY_CUTOFF_1',
  'EARLY_CUTOFF_2',
  'MIN_GAP_MIN',
  'GAP_PENALTY',
  'END_PENALTY',
  'REOPT_PASSES',
  'LOAD_MODE',
  'W_HARD',
  'HARD_PREF_TYPE',
  'HARD_PREF_WEIGHT',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  onExportBackup,
  onImportBackup,
  onRequestResetWorkspace,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            System Settings & Portability
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            All 29 optimization, capacity, and schedule settings. Changes apply on next Generate or Iterate Again.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdate(DEFAULT_SETTINGS)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Settings
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={onRequestResetWorkspace}
            className="whitespace-nowrap shrink-0 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Factory Reset All Data
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-4 py-2.5">Key</th>
                <th className="w-44 px-4 py-2.5">Value</th>
                <th className="px-4 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SETTING_ORDER.map((key) => {
                const val = settings[key];
                const isTime =
                  key === 'DAY_START_TIME' ||
                  key === 'NIGHT_START_TIME' ||
                  key === 'EARLY_CUTOFF_1' ||
                  key === 'EARLY_CUTOFF_2';
                const isDate = key === 'BIWEEKLY_REFERENCE_DATE';

                return (
                  <tr key={key} className="hover:bg-slate-50/70">
                    <td className="font-mono-num px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {key}
                    </td>
                    <td className="px-4 py-1.5">
                      {key === 'LOAD_MODE' ? (
                        <select
                          value={settings.LOAD_MODE}
                          onChange={(e) =>
                            onUpdate({
                              ...settings,
                              LOAD_MODE: e.target.value as 'History' | 'Manual',
                            })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                        >
                          <option value="History">History</option>
                          <option value="Manual">Manual</option>
                        </select>
                      ) : key === 'HARD_PREF_TYPE' ? (
                        <select
                          value={settings.HARD_PREF_TYPE}
                          onChange={(e) =>
                            onUpdate({ ...settings, HARD_PREF_TYPE: e.target.value })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                        >
                          <option value="">(Off)</option>
                          <option value="SHIFT">SHIFT</option>
                          <option value="OD">OD</option>
                          <option value="HYBRID">HYBRID</option>
                          <option value="MIDDAY">MIDDAY</option>
                        </select>
                      ) : isTime ? (
                        <input
                          type="time"
                          value={String(val)}
                          onChange={(e) => onUpdate({ ...settings, [key]: e.target.value })}
                          className="font-mono-num w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                        />
                      ) : isDate ? (
                        <input
                          type="date"
                          value={String(val)}
                          onChange={(e) => onUpdate({ ...settings, [key]: e.target.value })}
                          className="font-mono-num w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                        />
                      ) : (
                        <input
                          type="number"
                          step="any"
                          value={Number(val)}
                          onChange={(e) =>
                            onUpdate({
                              ...settings,
                              [key]: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="font-mono-num w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-right text-xs text-slate-900"
                        />
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{SETTING_DESCRIPTIONS[key]}</td>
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
