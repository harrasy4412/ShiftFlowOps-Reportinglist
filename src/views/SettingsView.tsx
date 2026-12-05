import React, { useRef } from 'react';
import {
  CloudDownload,
  CloudUpload,
  Database,
  Download,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { DEFAULT_MATRIX_SETTINGS, DEFAULT_SETTINGS, SETTING_DESCRIPTIONS } from '../data/seedData';
import { normalizeMatrixSettings } from '../engine/matrix';
import type { CloudSyncState } from '../lib/supabaseWorkspace';
import {
  MatrixSettings,
  RadarCategory,
  RemarkCategory,
  SystemSettings,
} from '../types/reporting';

interface SettingsViewProps {
  settings: SystemSettings;
  matrixSettings: MatrixSettings;
  onUpdate: (s: SystemSettings) => void;
  onUpdateMatrixSettings: (ms: MatrixSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => void;
  onRequestResetWorkspace: () => void;
  cloudUser: string;
  syncStatus: CloudSyncState;
  lastSyncedAt: string | null;
  lastSyncedBy: string | null;
  isBackupPaused: boolean;
  onToggleBackupPaused: () => void;
  onPullCloud: () => void;
  onPushCloud: () => void;
}

const RADAR_CATEGORIES: RadarCategory[] = ['FX', 'Omni', 'SARX', 'XT'];
const REMARK_CATEGORIES: RemarkCategory[] = ['DQP', 'No DQP Check'];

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
  'DS_EARLY_CUTOFF_1',
  'DS_EARLY_CUTOFF_2',
  'NS_EARLY_CUTOFF_1',
  'NS_EARLY_CUTOFF_2',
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
  matrixSettings: rawMatrixSettings,
  onUpdate,
  onUpdateMatrixSettings,
  onExportBackup,
  onImportBackup,
  onRequestResetWorkspace,
  cloudUser,
  syncStatus,
  lastSyncedAt,
  lastSyncedBy,
  isBackupPaused,
  onToggleBackupPaused,
  onPullCloud,
  onPushCloud,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const matrixSettings = normalizeMatrixSettings(rawMatrixSettings);
  const matrixWeightTotal =
    matrixSettings.weights.radar +
    matrixSettings.weights.time +
    matrixSettings.weights.remark;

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

  const syncLabel =
    syncStatus === 'syncing'
      ? 'Menyimpan otomatis...'
      : isBackupPaused
      ? 'Backup Otomatis Dijeda'
      : syncStatus === 'synced'
      ? 'Tersimpan otomatis di Database'
      : syncStatus === 'error' || syncStatus === 'table-missing'
      ? 'Mencoba simpan otomatis...'
      : 'Siap';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            System Settings & Portability
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Load Report Matrix weights/mappings plus all 31 optimization, capacity, and schedule settings. Matrix updates automatically recalculate load &amp; utilization.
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

      {/* Database Sync Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-[#0F4C81]" />
              <h2 className="text-sm font-semibold text-slate-900">
                Penyimpanan Database &amp; Akun
              </h2>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  isBackupPaused
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : syncStatus === 'synced'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : syncStatus === 'error' || syncStatus === 'table-missing'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {syncLabel}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {isBackupPaused
                ? 'Backup otomatis sedang dijeda: perubahan disimpan lokal hingga backup dilanjutkan atau Anda menekan Simpan ke Database.'
                : 'Sinkronisasi otomatis aktif: setiap perubahan data otomatis tersimpan ke Database.'}
            </p>
            <p className="text-xs text-slate-500">
              Akun aktif: <strong className="text-slate-900">{cloudUser}</strong>
              {lastSyncedAt && (
                <>
                  {' '}
                  · Terakhir tersimpan{' '}
                  <span className="font-mono-num">
                    {new Date(lastSyncedAt).toLocaleTimeString()}
                  </span>
                  {lastSyncedBy ? ` (${lastSyncedBy})` : ''}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleBackupPaused}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium ${
                isBackupPaused
                  ? 'border-[#0F4C81] bg-[#0F4C81]/10 text-[#0F4C81] hover:bg-[#0F4C81]/15'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isBackupPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {isBackupPaused ? 'Lanjutkan Backup' : 'Jeda Backup'}
            </button>
            <button
              type="button"
              onClick={onPullCloud}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <CloudDownload className="h-3.5 w-3.5 text-[#0F4C81]" />
              Muat dari Database
            </button>
            <button
              type="button"
              onClick={onPushCloud}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Simpan ke Database
            </button>
          </div>
        </div>
      </section>

      {/* Load Report Matrix — 3-Factor Weights & Mappings */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Load Report Matrix — 3-Factor Weights &amp; Mappings
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Perubahan bobot dan mapping langsung memperbarui Load Matrix, Applied Load, dan utilization. Tekan Generate / Iterate Again untuk mengurutkan ulang PIC Ranking otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateMatrixSettings(DEFAULT_MATRIX_SETTINGS)}
            className="inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Matrix Config
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
          {/* Factor Weights */}
          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">Bobot 3 Faktor Utama</span>
              <span className="font-mono-num text-[11px] text-slate-500">
                Total: {matrixWeightTotal}
              </span>
            </div>
            {(
              [
                ['radar', 'Radar Type'],
                ['time', 'Time of Creation'],
                ['remark', 'Remark Type'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-700">{label}</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={matrixSettings.weights[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      weights: {
                        ...matrixSettings.weights,
                        [k]: Math.max(0, parseFloat(e.target.value) || 0),
                      },
                    })
                  }
                  className="font-mono-num w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right text-slate-900"
                />
              </label>
            ))}
            <label className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
              <span className="text-slate-700">Load Floor</span>
              <input
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={matrixSettings.loadFloor}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    loadFloor: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)),
                  })
                }
                className="font-mono-num w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right text-slate-900"
              />
            </label>
          </div>

          {/* Radar Type Mappings */}
          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">Mapping Radar Type</span>
              <span className="text-[11px] text-slate-500">2D (FX/Omni/SARX) &gt; 3D (XT)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {RADAR_CATEGORIES.map((k) => (
                <label key={k} className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-medium text-slate-700">{k}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.05"
                    value={matrixSettings.maps.radar[k]}
                    onChange={(e) =>
                      onUpdateMatrixSettings({
                        ...matrixSettings,
                        maps: {
                          ...matrixSettings.maps,
                          radar: {
                            ...matrixSettings.maps.radar,
                            [k]: parseFloat(e.target.value) || 0,
                          },
                        },
                      })
                    }
                    className="font-mono-num w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Remark Type Mappings */}
          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">Mapping Remark Type</span>
              <span className="text-[11px] text-slate-500">DQP &gt; No DQP Check</span>
            </div>
            <div className="space-y-2">
              {REMARK_CATEGORIES.map((k) => (
                <label key={k} className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-medium text-slate-700">{k}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.05"
                    value={matrixSettings.maps.remark[k]}
                    onChange={(e) =>
                      onUpdateMatrixSettings({
                        ...matrixSettings,
                        maps: {
                          ...matrixSettings.maps,
                          remark: {
                            ...matrixSettings.maps.remark,
                            [k]: parseFloat(e.target.value) || 0,
                          },
                        },
                      })
                    }
                    className="font-mono-num w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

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
                  key === 'DS_EARLY_CUTOFF_1' ||
                  key === 'DS_EARLY_CUTOFF_2' ||
                  key === 'NS_EARLY_CUTOFF_1' ||
                  key === 'NS_EARLY_CUTOFF_2';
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
