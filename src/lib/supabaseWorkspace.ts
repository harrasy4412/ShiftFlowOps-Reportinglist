import { buildSeedHistory } from '../data/seedData';
import type { PersistedWorkspace } from '../hooks/useReportingStore';
import type { GeneratedRun, HistoryEntry } from '../types/reporting';
import { supabase } from './supabaseClient';

export const SHARED_WORKSPACE_ID = 'shared-ops-main';

export type CloudSyncState =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'table-missing'
  | 'error';

export interface CloudHistoryDelta {
  upserts: HistoryEntry[];
  deletedUids: string[];
}

export interface CloudSerializedWorkspace extends Omit<PersistedWorkspace, 'history'> {
  history?: HistoryEntry[];
  historyMode?: 'delta' | 'full';
  historyDelta?: CloudHistoryDelta;
}

export interface CloudWorkspaceFetchResult {
  status: 'found' | 'empty' | 'table-missing' | 'error';
  payload?: Partial<PersistedWorkspace>;
  updatedAt?: string;
  updatedBy?: string;
  message?: string;
}

export interface CloudWorkspaceSaveResult {
  ok: boolean;
  tableMissing?: boolean;
  updatedAt?: string;
  message?: string;
}

function isMissingTableError(code?: string, message?: string): boolean {
  const m = (message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    m.includes('could not find the table') ||
    m.includes('does not exist')
  );
}

function trimRunsForCloud(
  runsByShift: Record<string, GeneratedRun> | undefined,
  lastRun: GeneratedRun | null
): Record<string, GeneratedRun> {
  if (!runsByShift) return {};
  const entries = Object.entries(runsByShift);
  if (entries.length <= 2) return runsByShift;

  const activeKey = lastRun
    ? `${lastRun.shiftDate}__${lastRun.isNight ? 'Night' : 'Day'}`
    : '';
  const kept: Record<string, GeneratedRun> = {};
  if (activeKey && runsByShift[activeKey]) {
    kept[activeKey] = runsByShift[activeKey];
  }
  for (let i = entries.length - 1; i >= 0 && Object.keys(kept).length < 2; i -= 1) {
    const [k, v] = entries[i];
    if (!kept[k]) kept[k] = v;
  }
  return kept;
}

export function serializeWorkspaceForCloud(
  state: PersistedWorkspace
): CloudSerializedWorkspace {
  const seed = buildSeedHistory();
  const compactRuns = trimRunsForCloud(state.runsByShift, state.lastRun);

  if (seed.length === 0) {
    return {
      ...state,
      runsByShift: compactRuns,
      historyMode: 'full',
    };
  }

  const seedByUid = new Map<string, string>();
  for (const row of seed) {
    seedByUid.set(row.uid, JSON.stringify(row));
  }

  const currentUids = new Set<string>();
  const upserts: HistoryEntry[] = [];

  for (const row of state.history) {
    currentUids.add(row.uid);
    const seedSerialized = seedByUid.get(row.uid);
    if (!seedSerialized || seedSerialized !== JSON.stringify(row)) {
      upserts.push(row);
    }
  }

  const deletedUids: string[] = [];
  for (const row of seed) {
    if (!currentUids.has(row.uid)) {
      deletedUids.push(row.uid);
    }
  }

  const { history: _omitHistory, ...rest } = state;
  return {
    ...rest,
    runsByShift: compactRuns,
    historyMode: 'delta',
    historyDelta: {
      upserts,
      deletedUids,
    },
  };
}

export function hydrateWorkspaceFromCloud(
  raw: Partial<CloudSerializedWorkspace>
): Partial<PersistedWorkspace> {
  if (raw.historyMode === 'delta' && raw.historyDelta) {
    const seed = buildSeedHistory();
    if (seed.length === 0) {
      const upserts = Array.isArray(raw.historyDelta.upserts) ? raw.historyDelta.upserts : [];
      return {
        ...raw,
        history: upserts.length > 0 ? upserts : undefined,
      };
    }

    const deleted = new Set(raw.historyDelta.deletedUids || []);
    const upsertMap = new Map<string, HistoryEntry>();
    const newEntries: HistoryEntry[] = [];
    const seedUids = new Set(seed.map((s) => s.uid));

    for (const item of raw.historyDelta.upserts || []) {
      if (!item || typeof item !== 'object') continue;
      if (seedUids.has(item.uid)) {
        upsertMap.set(item.uid, item);
      } else {
        newEntries.push(item);
      }
    }

    const reconstructed = [
      ...newEntries,
      ...seed
        .filter((s) => !deleted.has(s.uid))
        .map((s) => upsertMap.get(s.uid) || s),
    ];

    return {
      ...raw,
      history: reconstructed,
    };
  }

  return raw as Partial<PersistedWorkspace>;
}

export async function fetchCloudWorkspace(): Promise<CloudWorkspaceFetchResult> {
  try {
    const { data, error } = await supabase
      .from('shiftflow_workspaces')
      .select('payload, updated_at, updated_by')
      .eq('workspace_id', SHARED_WORKSPACE_ID)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error.code, error.message)) {
        return {
          status: 'table-missing',
          message: 'Tabel shiftflow_workspaces belum ditemukan di database.',
        };
      }
      return {
        status: 'error',
        message: error.message,
      };
    }

    if (!data || !data.payload) {
      return { status: 'empty' };
    }

    const hydrated = hydrateWorkspaceFromCloud(
      data.payload as Partial<CloudSerializedWorkspace>
    );

    return {
      status: 'found',
      payload: hydrated,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
      updatedBy: typeof data.updated_by === 'string' ? data.updated_by : undefined,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal terhubung ke database.',
    };
  }
}

export async function saveCloudWorkspace(
  payload: PersistedWorkspace,
  updatedBy: string
): Promise<CloudWorkspaceSaveResult> {
  const nowIso = new Date().toISOString();
  try {
    const compactPayload = serializeWorkspaceForCloud(payload);
    const { error } = await supabase.from('shiftflow_workspaces').upsert(
      {
        workspace_id: SHARED_WORKSPACE_ID,
        payload: compactPayload,
        updated_by: updatedBy,
        updated_at: nowIso,
      },
      { onConflict: 'workspace_id' }
    );

    if (error) {
      if (isMissingTableError(error.code, error.message)) {
        return {
          ok: false,
          tableMissing: true,
          message: 'Tabel shiftflow_workspaces belum ditemukan di database.',
        };
      }
      return {
        ok: false,
        message: error.message,
      };
    }

    return {
      ok: true,
      updatedAt: nowIso,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menyimpan data ke database.',
    };
  }
}
