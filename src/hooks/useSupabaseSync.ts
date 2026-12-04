import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { formatDisplayUsername, supabase } from '../lib/supabaseClient';
import {
  CloudSyncState,
  fetchCloudWorkspace,
  saveCloudWorkspace,
} from '../lib/supabaseWorkspace';
import type { PersistedWorkspace } from './useReportingStore';

interface UseSupabaseSyncParams {
  state: PersistedWorkspace;
  replaceWorkspaceFromCloud: (payload: Partial<PersistedWorkspace>) => boolean;
  onNotify: (tone: 'info' | 'success' | 'warning', message: string) => void;
}

export function useSupabaseSync({
  state,
  replaceWorkspaceFromCloud,
  onNotify,
}: UseSupabaseSyncParams) {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [syncStatus, setSyncStatus] = useState<CloudSyncState>('idle');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncedBy, setLastSyncedBy] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const initialSyncedUserIdRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const hasPendingSaveRef = useRef(false);

  const authUser: User | null = session?.user ?? null;
  const displayUsername = formatDisplayUsername(authUser);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const pushToCloud = useCallback(
    async (silent = false, allowRetry = true) => {
      if (!session?.user) return;
      hasPendingSaveRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      setSyncStatus('syncing');
      setSyncMessage(null);
      const actor = formatDisplayUsername(session.user);
      const res = await saveCloudWorkspace(stateRef.current, actor);

      if (res.ok) {
        setSyncStatus('synced');
        setLastSyncedAt(res.updatedAt || new Date().toISOString());
        setLastSyncedBy(actor);
        if (!silent) {
          onNotify('success', 'Data berhasil disimpan ke Supabase.');
        }
      } else if (res.tableMissing) {
        setSyncStatus('table-missing');
        setSyncMessage(res.message || 'Tabel sinkronisasi belum tersedia.');
        if (!silent) {
          onNotify('warning', 'Tabel sinkronisasi di Supabase belum tersedia.');
        }
      } else {
        setSyncStatus('error');
        setSyncMessage(res.message || 'Gagal menyimpan ke Supabase.');
        if (allowRetry) {
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            void pushToCloud(true, false);
          }, 3000);
        }
        if (!silent) {
          onNotify('warning', res.message || 'Gagal menyimpan ke Supabase.');
        }
      }
    },
    [session, onNotify]
  );

  const pullFromCloud = useCallback(
    async (silent = false) => {
      if (!session?.user) return;
      setSyncStatus('syncing');
      setSyncMessage(null);
      const res = await fetchCloudWorkspace();

      if (res.status === 'table-missing') {
        setSyncStatus('table-missing');
        setSyncMessage(res.message || 'Tabel sinkronisasi belum tersedia.');
        if (!silent) {
          onNotify('warning', 'Tabel sinkronisasi di Supabase belum tersedia.');
        }
        return;
      }

      if (res.status === 'error') {
        setSyncStatus('error');
        setSyncMessage(res.message || 'Gagal mengambil data dari Supabase.');
        if (!silent) {
          onNotify('warning', res.message || 'Gagal memuat data dari Supabase.');
        }
        return;
      }

      if (res.status === 'found' && res.payload) {
        skipNextAutoSaveRef.current = true;
        const ok = replaceWorkspaceFromCloud(res.payload);
        if (ok) {
          setSyncStatus('synced');
          setLastSyncedAt(res.updatedAt || new Date().toISOString());
          setLastSyncedBy(res.updatedBy || null);
          if (!silent) {
            onNotify('success', 'Data berhasil dimuat dari Supabase.');
          }
          return;
        }
      }

      const actor = formatDisplayUsername(session.user);
      const saved = await saveCloudWorkspace(stateRef.current, actor);
      if (saved.ok) {
        setSyncStatus('synced');
        setLastSyncedAt(saved.updatedAt || new Date().toISOString());
        setLastSyncedBy(actor);
        if (!silent) {
          onNotify('success', 'Data awal berhasil disimpan ke Supabase.');
        }
      } else if (saved.tableMissing) {
        setSyncStatus('table-missing');
        setSyncMessage(saved.message || 'Tabel sinkronisasi belum tersedia.');
      } else {
        setSyncStatus('error');
        setSyncMessage(saved.message || 'Gagal menyimpan data ke Supabase.');
      }
    },
    [session, replaceWorkspaceFromCloud, onNotify]
  );

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setAuthChecking(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        clearTimers();
        hasPendingSaveRef.current = false;
        initialSyncedUserIdRef.current = null;
        setSyncStatus('idle');
        setSyncMessage(null);
      }
    });

    return () => {
      active = false;
      clearTimers();
      listener.subscription.unsubscribe();
    };
  }, [clearTimers]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (initialSyncedUserIdRef.current === userId) return;
    initialSyncedUserIdRef.current = userId;
    void pullFromCloud(true);
  }, [session, pullFromCloud]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (initialSyncedUserIdRef.current !== userId) return;
    if (syncStatus === 'table-missing') return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    hasPendingSaveRef.current = true;
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void pushToCloud(true, true);
    }, 800);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [state, session, syncStatus, pushToCloud]);

  // Flush any pending unsaved changes immediately when tab loses visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && hasPendingSaveRef.current && session?.user) {
        clearTimers();
        void pushToCloud(true, false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [session, clearTimers, pushToCloud]);

  const handleAuthSuccess = useCallback((nextSession: Session) => {
    setSession(nextSession);
  }, []);

  const signOut = useCallback(async () => {
    clearTimers();
    if (hasPendingSaveRef.current && session?.user) {
      await pushToCloud(true, false);
    }
    initialSyncedUserIdRef.current = null;
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state even if offline
    }
    setSession(null);
    setSyncStatus('idle');
    setSyncMessage(null);
  }, [clearTimers, session, pushToCloud]);

  return {
    session,
    authUser,
    displayUsername,
    authChecking,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    lastSyncedBy,
    handleAuthSuccess,
    pullFromCloud,
    pushToCloud,
    signOut,
  };
}
