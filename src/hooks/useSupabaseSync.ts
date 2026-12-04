import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  SINGLE_ACCOUNT_USERNAME,
  authenticateSingleAccountWithSupabase,
  checkSupabaseReachable,
  formatDisplayUsername,
  supabase,
} from '../lib/supabaseClient';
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
  const [loggedInUsername, setLoggedInUsername] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [syncStatus, setSyncStatus] = useState<CloudSyncState>('idle');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncedBy, setLastSyncedBy] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  const loggedInUsernameRef = useRef<string | null>(null);
  loggedInUsernameRef.current = loggedInUsername;

  const pullAttemptedForUserRef = useRef<string | null>(null);
  const initialPullDoneForUserRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const hasPendingSaveRef = useRef(false);
  const savingInFlightRef = useRef(false);
  const resaveQueuedRef = useRef(false);

  const authUser: User | null = session?.user ?? null;
  const isAuthenticated = Boolean(authUser || loggedInUsername);
  const displayUsername = formatDisplayUsername(authUser, loggedInUsername);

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

  const resolveActiveSession = useCallback(async (): Promise<Session | null> => {
    if (sessionRef.current?.user) return sessionRef.current;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        sessionRef.current = data.session;
        setSession(data.session);
        return data.session;
      }
    } catch {
      // Ignore offline/memory lookup error
    }
    return null;
  }, []);

  const pushToCloud = useCallback(
    async (silent = false, allowRetry = true) => {
      const activeSession = await resolveActiveSession();
      if (!activeSession?.user) {
        if (!silent) {
          setSyncStatus('syncing');
          const health = await checkSupabaseReachable();
          setSyncStatus('error');
          setSyncMessage(health.message);
          onNotify('warning', health.message);
        }
        return;
      }

      if (savingInFlightRef.current) {
        resaveQueuedRef.current = true;
        return;
      }

      savingInFlightRef.current = true;
      hasPendingSaveRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      setSyncStatus('syncing');
      setSyncMessage(null);

      try {
        const actor = formatDisplayUsername(activeSession.user, SINGLE_ACCOUNT_USERNAME);
        const res = await saveCloudWorkspace(stateRef.current, actor);

        if (res.ok) {
          setSyncStatus('synced');
          setLastSyncedAt(res.updatedAt || new Date().toISOString());
          setLastSyncedBy(actor);
          if (!silent) {
            onNotify('success', 'Data berhasil disimpan ke Supabase.');
          }
        } else if (res.tableMissing) {
          resaveQueuedRef.current = false;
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
      } finally {
        savingInFlightRef.current = false;
        if (resaveQueuedRef.current && sessionRef.current?.user) {
          resaveQueuedRef.current = false;
          void pushToCloud(true, allowRetry);
        } else {
          resaveQueuedRef.current = false;
        }
      }
    },
    [resolveActiveSession, onNotify]
  );

  const pullFromCloud = useCallback(
    async (silent = false) => {
      const activeSession = await resolveActiveSession();
      if (!activeSession?.user) {
        if (!silent) {
          setSyncStatus('syncing');
          const health = await checkSupabaseReachable();
          setSyncStatus('error');
          setSyncMessage(health.message);
          onNotify('warning', health.message);
        }
        return;
      }

      const userId = activeSession.user.id;
      setSyncStatus('syncing');
      setSyncMessage(null);

      try {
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

        const actor = formatDisplayUsername(activeSession.user, SINGLE_ACCOUNT_USERNAME);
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
      } finally {
        if (sessionRef.current?.user?.id === userId) {
          initialPullDoneForUserRef.current = userId;
        }
      }
    },
    [resolveActiveSession, replaceWorkspaceFromCloud, onNotify]
  );

  useEffect(() => {
    let active = true;
    const fallbackTimer = window.setTimeout(() => {
      if (active) setAuthChecking(false);
    }, 1500);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const nextSession = data.session ?? null;
        setSession(nextSession);
        if (nextSession?.user) {
          setLoggedInUsername(
            formatDisplayUsername(nextSession.user, SINGLE_ACCOUNT_USERNAME)
          );
        }
        setAuthChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setAuthChecking(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setLoggedInUsername(formatDisplayUsername(nextSession.user, SINGLE_ACCOUNT_USERNAME));
      } else if (event === 'SIGNED_OUT') {
        clearTimers();
        hasPendingSaveRef.current = false;
        resaveQueuedRef.current = false;
        pullAttemptedForUserRef.current = null;
        initialPullDoneForUserRef.current = null;
        setLoggedInUsername(null);
        setSyncStatus('idle');
        setSyncMessage(null);
      }
    });

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      clearTimers();
      listener.subscription.unsubscribe();
    };
  }, [clearTimers]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (pullAttemptedForUserRef.current === userId) return;
    pullAttemptedForUserRef.current = userId;
    void pullFromCloud(true);
  }, [session?.user?.id, pullFromCloud]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (initialPullDoneForUserRef.current !== userId) return;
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
  }, [state, session?.user?.id, syncStatus, pushToCloud]);

  // Flush any pending unsaved changes immediately when tab loses visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'hidden' &&
        hasPendingSaveRef.current &&
        sessionRef.current?.user
      ) {
        clearTimers();
        void pushToCloud(true, false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearTimers, pushToCloud]);

  const signIn = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const result = await authenticateSingleAccountWithSupabase(username, password);
      if (!result.ok) {
        return { ok: false, error: result.error || 'Username atau password salah.' };
      }

      const nextUser = result.username || SINGLE_ACCOUNT_USERNAME;
      loggedInUsernameRef.current = nextUser;
      setLoggedInUsername(nextUser);

      if (result.session) {
        sessionRef.current = result.session;
        setSession(result.session);
      } else {
        sessionRef.current = null;
        setSession(null);
        setSyncStatus('error');
        setSyncMessage(
          result.warning || 'Server cloud belum merespons. Data tersimpan di perangkat ini.'
        );
        onNotify(
          'warning',
          result.warning || 'Masuk dalam mode lokal sementara karena server cloud belum merespons.'
        );
      }

      return { ok: true };
    },
    [onNotify]
  );

  const signOut = useCallback(async () => {
    clearTimers();
    if (hasPendingSaveRef.current && sessionRef.current?.user) {
      await pushToCloud(true, false);
    }
    pullAttemptedForUserRef.current = null;
    initialPullDoneForUserRef.current = null;
    hasPendingSaveRef.current = false;
    resaveQueuedRef.current = false;
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state even if offline
    }
    sessionRef.current = null;
    loggedInUsernameRef.current = null;
    setSession(null);
    setLoggedInUsername(null);
    setSyncStatus('idle');
    setSyncMessage(null);
  }, [clearTimers, pushToCloud]);

  return {
    session,
    authUser,
    isAuthenticated,
    displayUsername,
    authChecking,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    lastSyncedBy,
    signIn,
    pullFromCloud,
    pushToCloud,
    signOut,
  };
}
