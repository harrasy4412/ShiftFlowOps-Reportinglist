import { supabase } from './supabaseClient';
import type { PersistedWorkspace } from '../hooks/useReportingStore';

export const SHARED_WORKSPACE_ID = 'shared-ops-main';

export type CloudSyncState =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'table-missing'
  | 'error';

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
          message: 'Tabel shiftflow_workspaces belum dibuat di Supabase.',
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

    return {
      status: 'found',
      payload: data.payload as Partial<PersistedWorkspace>,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
      updatedBy: typeof data.updated_by === 'string' ? data.updated_by : undefined,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal terhubung ke Supabase.',
    };
  }
}

export async function saveCloudWorkspace(
  payload: PersistedWorkspace,
  updatedBy: string
): Promise<CloudWorkspaceSaveResult> {
  const nowIso = new Date().toISOString();
  try {
    const { error } = await supabase.from('shiftflow_workspaces').upsert(
      {
        workspace_id: SHARED_WORKSPACE_ID,
        payload,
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
          message: 'Tabel shiftflow_workspaces belum dibuat di Supabase.',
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
      message: err instanceof Error ? err.message : 'Gagal menyimpan data ke Supabase.',
    };
  }
}
