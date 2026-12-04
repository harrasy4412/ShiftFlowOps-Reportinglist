import React, { useState } from 'react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { DEFAULT_MATRIX_SETTINGS } from '../data/seedData';
import { MatrixSettings, MatrixSummary, SystemSettings } from '../types/reporting';

interface MatrixViewProps {
  matrixSettings: MatrixSettings;
  matrixSummary: MatrixSummary;
  settings: SystemSettings;
  onUpdateMatrixSettings: (ms: MatrixSettings) => void;
}

export const MatrixView: React.FC<MatrixViewProps> = ({
  matrixSettings,
  matrixSummary,
  settings,
  onUpdateMatrixSettings,
}) => {
  const [viewMode, setViewMode] = useState<'summary' | 'factors'>('summary');

  const weightTotal =
    matrixSettings.weights.time +
    matrixSettings.weights.status +
    matrixSettings.weights.trend +
    matrixSettings.weights.conn +
    matrixSettings.weights.type +
    matrixSettings.weights.diff;

  const setWeight = (key: keyof MatrixSettings['weights'], v: number) => {
    onUpdateMatrixSettings({
      ...matrixSettings,
      weights: { ...matrixSettings.weights, [key]: v },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dynamic Load Matrix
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

      {/* Top Parameters, Weights, and Capacity Scale */}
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
              <label className="text-slate-600">Week weight vs baseline (0–1)</label>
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
                    loadFloor: parseFloat(e.target.value) || 0,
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
                    hardPercentile: parseFloat(e.target.value) || 0.75,
                  })
                }
                className="font-mono-num w-28 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Factor Weights */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold text-slate-900">
            Factor Weights (Total: <span className="font-mono-num">{weightTotal}</span>)
          </h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {(
              [
                ['time', 'Time of creation'],
                ['status', 'Status (Done / Unable)'],
                ['trend', 'Event trend (TARP 1–4)'],
                ['conn', 'Radar connection'],
                ['type', 'Report type'],
                ['diff', 'Difficulty (1–3)'],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">{label}</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={matrixSettings.weights[k]}
                  onChange={(e) => setWeight(k, parseFloat(e.target.value) || 0)}
                  className="font-mono-num w-24 rounded border border-slate-300 bg-amber-50/40 px-2 py-1 text-right text-slate-900"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Capacity Scale & Category Scores */}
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

      {/* Category Mapping Score Editor */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-xs font-semibold text-slate-900">
          Category Score Mappings (0 = light work, 1 = heavy work)
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-5">
          {/* Status */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700">Status</div>
            {(['Done', 'Unable'] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">{k}</span>
                <input
                  type="number"
                  step="0.05"
                  value={matrixSettings.maps.status[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      maps: {
                        ...matrixSettings.maps,
                        status: { ...matrixSettings.maps.status, [k]: parseFloat(e.target.value) || 0 },
                      },
                    })
                  }
                  className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
          {/* TARP */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700">TARP Level</div>
            {([1, 2, 3, 4] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">TARP {k}</span>
                <input
                  type="number"
                  step="0.01"
                  value={matrixSettings.maps.trend[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      maps: {
                        ...matrixSettings.maps,
                        trend: { ...matrixSettings.maps.trend, [k]: parseFloat(e.target.value) || 0 },
                      },
                    })
                  }
                  className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
          {/* Connection */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700">Connection</div>
            {(['Poor', 'Fair', 'Good'] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">{k}</span>
                <input
                  type="number"
                  step="0.05"
                  value={matrixSettings.maps.conn[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      maps: {
                        ...matrixSettings.maps,
                        conn: { ...matrixSettings.maps.conn, [k]: parseFloat(e.target.value) || 0 },
                      },
                    })
                  }
                  className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
          {/* Report Type */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700">Report Type</div>
            {(['Daily', 'Weekly', 'Biweekly'] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">{k}</span>
                <input
                  type="number"
                  step="0.05"
                  value={matrixSettings.maps.type[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      maps: {
                        ...matrixSettings.maps,
                        type: { ...matrixSettings.maps.type, [k]: parseFloat(e.target.value) || 0 },
                      },
                    })
                  }
                  className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
          {/* Difficulty */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700">Difficulty</div>
            {([1, 2, 3] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Level {k}</span>
                <input
                  type="number"
                  step="0.01"
                  value={matrixSettings.maps.diff[k]}
                  onChange={(e) =>
                    onUpdateMatrixSettings({
                      ...matrixSettings,
                      maps: {
                        ...matrixSettings.maps,
                        diff: { ...matrixSettings.maps.diff, [k]: parseFloat(e.target.value) || 0 },
                      },
                    })
                  }
                  className="font-mono-num w-16 rounded border border-slate-300 bg-amber-50/40 px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Matrix Output Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Computed Report Load Matrix ({matrixSummary.rows.length} reports)
          </h2>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Summary View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('factors')}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === 'factors' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Factor Breakdown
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
                <th className="px-2.5 py-2.5">Type</th>
                <th className="px-2.5 py-2.5 text-right">Manual</th>
                <th className="px-2.5 py-2.5 text-right">N_all</th>
                <th className="px-2.5 py-2.5 text-right">N_wk</th>
                {viewMode === 'factors' && (
                  <>
                    <th className="px-2.5 py-2.5 text-right">Time_wk</th>
                    <th className="px-2.5 py-2.5 text-right">Time_all</th>
                    <th className="px-2.5 py-2.5 text-right">F_Time</th>
                    <th className="px-2.5 py-2.5 text-right">F_Status</th>
                    <th className="px-2.5 py-2.5 text-right">F_Trend</th>
                    <th className="px-2.5 py-2.5 text-right">F_Conn</th>
                    <th className="px-2.5 py-2.5 text-right">F_Type</th>
                    <th className="px-2.5 py-2.5 text-right">F_Diff</th>
                  </>
                )}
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
                  <td className="px-2.5 py-2 text-slate-600">{r.type}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.manualLoad.toFixed(2)}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.nAll}</td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">{r.nWeek}</td>
                  {viewMode === 'factors' && (
                    <>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.timeWeek !== null ? r.timeWeek.toFixed(1) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.timeAll !== null ? r.timeAll.toFixed(1) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fTime !== null ? r.fTime.toFixed(2) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fStatus !== null ? r.fStatus.toFixed(2) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fTrend !== null ? r.fTrend.toFixed(2) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fConn !== null ? r.fConn.toFixed(2) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fType !== null ? r.fType.toFixed(2) : '-'}
                      </td>
                      <td className="font-mono-num px-2.5 py-2 text-right text-slate-600">
                        {r.fDiff !== null ? r.fDiff.toFixed(2) : '-'}
                      </td>
                    </>
                  )}
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.rawScore !== null ? r.rawScore.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
                    {r.loadPct !== null ? r.loadPct.toFixed(2) : '-'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right text-slate-700">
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
