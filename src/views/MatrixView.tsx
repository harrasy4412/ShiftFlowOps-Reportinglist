import React, { useState } from 'react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { DEFAULT_MATRIX_SETTINGS } from '../data/seedData';
import { normalizeMatrixSettings } from '../engine/matrix';
import {
  MatrixSettings,
  MatrixSummary,
  RadarCategory,
  RemarkCategory,
  SystemSettings,
} from '../types/reporting';

interface MatrixViewProps {
  matrixSettings: MatrixSettings;
  matrixSummary: MatrixSummary;
  settings: SystemSettings;
  onUpdateMatrixSettings: (ms: MatrixSettings) => void;
}

const RADAR_CATEGORIES: RadarCategory[] = ['FX', 'Omni', 'SARX', 'XT'];
const REMARK_CATEGORIES: RemarkCategory[] = ['DQP', 'No DQP Check'];

export const MatrixView: React.FC<MatrixViewProps> = ({
  matrixSettings: rawMatrixSettings,
  matrixSummary,
  settings,
  onUpdateMatrixSettings,
}) => {
  const [showDurations, setShowDurations] = useState(false);
  const matrixSettings = normalizeMatrixSettings(rawMatrixSettings);

  const weightTotal =
    matrixSettings.weights.radar +
    matrixSettings.weights.time +
    matrixSettings.weights.remark;

  const setWeight = (key: keyof MatrixSettings['weights'], v: number) => {
    onUpdateMatrixSettings({
      ...matrixSettings,
      weights: { ...matrixSettings.weights, [key]: Math.max(0, v) },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dynamic Load Matrix (3-Factor Model)
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Window: <span className="font-mono-num">{matrixSummary.windowStart}</span> to{' '}
            <span className="font-mono-num">{matrixSummary.windowEndCalc}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            Load Scale Applied:{' '}
            <span className="font-mono-num font-semibold text-[#0F4C81]">
              {matrixSummary.loadScaleApplied.toFixed(3)}×
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            Mode: <span className="font-semibold">{settings.LOAD_MODE}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateMatrixSettings(DEFAULT_MATRIX_SETTINGS)}
          className="whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Reset Matrix Defaults
        </button>
      </div>

      {/* Top Parameters, 3-Factor Weights, and Capacity Scale */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Matrix Parameters */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold text-slate-900">Window & Percentile Parameters</h2>
          <div className="mt-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Window (days)</label>
              <input
                type="number"
                min="1"
                value={matrixSettings.windowDays}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    windowDays: parseInt(e.target.value, 10) || 7,
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Window end (blank = latest)</label>
              <input
                type="date"
                value={matrixSettings.windowEnd}
                onChange={(e) =>
                  onUpdateMatrixSettings({ ...matrixSettings, windowEnd: e.target.value })
                }
                className="font-mono-num w-36 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Recent vs baseline weight (0–1)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={matrixSettings.weekWeight}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    weekWeight: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)),
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Min history records</label>
              <input
                type="number"
                min="1"
                value={matrixSettings.minRecords}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    minRecords: parseInt(e.target.value, 10) || 1,
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Load floor (0–1)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={matrixSettings.loadFloor}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    loadFloor: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)),
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-600">Hard percentile (&gt;=)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={matrixSettings.hardPercentile}
                onChange={(e) =>
                  onUpdateMatrixSettings({
                    ...matrixSettings,
                    hardPercentile: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0.75)),
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* 3-Factor Weights */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold text-slate-900">
            3-Factor Weights (Total: <span className="font-mono-num">{weightTotal}</span>)
          </h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {(
              [
                ['radar', 'Radar Type (FX / Omni / SARX / XT)'],
                ['time', 'Time of Creation (09_HISTORY)'],
                ['remark', 'Remark Type (DQP / No DQP Check)'],
              ] as const
            ).map(([k, label]) => {
              const share =
                weightTotal > 0 ? Math.round((matrixSettings.weights[k] / weightTotal) * 100) : 0;
              return (
                <div key={k} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">
                    {label}{' '}
                    <span className="font-mono-num text-[11px] text-slate-400">({share}%)</span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={matrixSettings.weights[k]}
                    onChange={(e) => setWeight(k, parseFloat(e.target.value) || 0)}
                    className="font-mono-num w-20 shrink-0 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Capacity Scale Preview */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold text-slate-900">Capacity Scale Preview</h2>
          <TopScrollContainer className="mt-3">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 text-left font-medium">Role Type</th>
                  <th className="py-1.5 text-right font-medium">Base</th>
                  <th className="py-1.5 text-right font-medium">Scaled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {(
                  [
                    ['SHIFT', settings.SHIFT_MAX_LOAD],
                    ['OD', settings.OD_MAX_LOAD],
                    ['HYBRID', settings.HYBRID_MAX_LOAD],
                    ['MIDDAY', settings.MIDDAY_MAX_LOAD],
                  ] as const
                ).map(([role, base]) => (
                  <tr key={role}>
                    <td className="py-1.5 font-sans font-medium text-slate-800">{role}</td>
                    <td className="py-1.5 text-right text-slate-600">{base.toFixed(2)}</td>
                    <td className="py-1.5 text-right font-semibold text-[#0F4C81]">
                      {(base * matrixSummary.loadScaleApplied).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopScrollContainer>
          <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Load scale (raw):</span>
              <span className="font-mono-num font-medium">{matrixSummary.loadScaleRaw.toFixed(3)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Applied scale:</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {matrixSummary.loadScaleApplied.toFixed(3)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Radar Type & Remark Type Score Mappings */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-xs font-semibold text-slate-900">
          Factor Value Mappings (Editable here or in Settings)
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-6 text-xs md:grid-cols-2">
          {/* Radar Type Mapping */}
          <div className="space-y-2 rounded-md border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">A. Radar Type Scores</span>
              <span className="text-[11px] text-slate-500">FX / Omni / SARX (2D) &gt; XT (3D)</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {RADAR_CATEGORIES.map((k) => (
                <label key={k} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 border border-slate-200">
                  <span className="font-medium text-slate-700">{k}</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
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
                    className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Remark Type Mapping */}
          <div className="space-y-2 rounded-md border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">C. Remark Type Scores</span>
              <span className="text-[11px] text-slate-500">DQP &gt; No DQP Check</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REMARK_CATEGORIES.map((k) => (
                <label key={k} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 border border-slate-200">
                  <span className="font-medium text-slate-700">{k}</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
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
                    className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right text-slate-900"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Matrix Output Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Computed Report Load Matrix ({matrixSummary.rows.length} reports)
          </h2>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setShowDurations(false)}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                !showDurations ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              3-Factor Matrix View
            </button>
            <button
              type="button"
              onClick={() => setShowDurations(true)}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                showDurations ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              + History Duration Detail
            </button>
          </div>
        </div>

        <TopScrollContainer>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-2.5 py-2.5">ID</th>
                <th className="px-2.5 py-2.5">Site</th>
                <th className="px-2.5 py-2.5">Sensor</th>
                <th className="px-2.5 py-2.5">Radar Type</th>
                <th className="px-2.5 py-2.5">Remark Type</th>
                <th className="px-2.5 py-2.5">Freq</th>
                <th className="px-2.5 py-2.5 text-right">Manual</th>
                <th className="px-2.5 py-2.5 text-right">N_all</th>
                <th className="px-2.5 py-2.5 text-right">N_wk</th>
                {showDurations && (
                  <>
                    <th className="px-2.5 py-2.5 text-right">Time_wk (m)</th>
                    <th className="px-2.5 py-2.5 text-right">Time_all (m)</th>
                    <th className="px-2.5 py-2.5 text-right">Time_blend (m)</th>
                  </>
                )}
                <th className="px-2.5 py-2.5 text-right">Radar Score</th>
                <th className="px-2.5 py-2.5 text-right">Time Score</th>
                <th className="px-2.5 py-2.5 text-right">Remark Score</th>
                <th className="px-2.5 py-2.5 text-right">Raw Score</th>
                <th className="px-2.5 py-2.5 text-right">Load Pct</th>
                <th className="px-2.5 py-2.5 text-right">Hist Load</th>
                <th className="px-2.5 py-2.5 text-right font-bold text-emerald-800">Applied Load</th>
                <th className="px-2.5 py-2.5">Hard?</th>
                <th className="px-2.5 py-2.5">Source</th>
                <th className="px-2.5 py-2.5 text-right">Rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixSummary.rows.map((r) => (
                <tr key={r.reportId} className={`hover:bg-slate-50/80 ${!r.active ? 'opacity-50' : ''}`}>
                  <td className="font-mono-num px-2.5 py-2 font-semibold text-slate-900">{r.reportId}</td>
                  <td className="px-2.5 py-2 text-slate-800 whitespace-nowrap">{r.site}</td>
                  <td className="px-2.5 py-2 text-slate-700 whitespace-nowrap">{r.sensor}</td>
                  <td className="px-2.5 py-2 whitespace-nowrap">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        r.radarCategory === 'XT'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-sky-50 text-[#0F4C81]'
                      }`}
                    >
                      {r.radarCategory}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 whitespace-nowrap">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        r.remarkCategory === 'No DQP Check'
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {r.remarkCategory}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 text-slate-600">{r.type}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.manualLoad.toFixed(2)}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.nAll}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.nWeek}</td>
                  {showDurations && (
                    <>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.timeWeek !== null ? r.timeWeek.toFixed(1) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.timeAll !== null ? r.timeAll.toFixed(1) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.timeBlend !== null ? r.timeBlend.toFixed(1) : '-'}
                      </td>
                    </>
                  )}
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.radarScore.toFixed(2)}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.timeScore !== null ? r.timeScore.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.remarkScore.toFixed(2)}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right font-medium text-slate-800">
                    {r.rawScore !== null ? r.rawScore.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.loadPct !== null ? r.loadPct.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right font-medium text-slate-800">
                    {r.histLoad !== null ? r.histLoad.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right font-bold text-emerald-800 bg-emerald-50/40">
                    {r.appliedLoad.toFixed(2)}
                  </td>
                  <td className={`px-2.5 py-2 font-semibold ${r.hardFlag ? 'text-red-700' : 'text-slate-400'}`}>
                    {r.hardFlag ? 'HARD' : '-'}
                  </td>
                  <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">{r.source}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                    {r.rank ?? '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TopScrollContainer>
      </div>
    </div>
  );
};
