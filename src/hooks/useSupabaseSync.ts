import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  SINGLE_ACCOUNT_USERNAME,
  SingleAccountAuthResult,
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

  // In-memory-only reconnect closure (never persisted) when login occurred while database was momentarily reconnecting
  const pendingReconnectRef = useRef<(() => Promise<SingleAccountAuthResult>) | null>(null);

  const pullAttemptedForUserRef = useRef<string | null>(null);
  const initialPullDoneRef = useRef(false);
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

  const resolveActiveSession = useCallback(
    async (attemptReconnect = true, preserveLocalStateOnConnect = false): Promise<Session | null> => {
      if (sessionRef.current?.user) return sessionRef.current;

      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          pendingReconnectRef.current = null;
          if (preserveLocalStateOnConnect) {
            pullAttemptedForUserRef.current = data.session.user.id;
            initialPullDoneRef.current = true;
          }
          sessionRef.current = data.session;
          setSession(data.session);
          return data.session;
        }
      } catch {
        // Ignore offline/memory lookup error
      }

      if (attemptReconnect && pendingReconnectRef.current) {
        try {
          const reconnectRes = await pendingReconnectRef.current();
          if (reconnectRes.session?.user) {
            pendingReconnectRef.current = null;
            if (preserveLocalStateOnConnect) {
              pullAttemptedForUserRef.current = reconnectRes.session.user.id;
              initialPullDoneRef.current = true;
            }
            sessionRef.current = reconnectRes.session;
            setSession(reconnectRes.session);
            return reconnectRes.session;
          }
        } catch {
          // Keep pendingReconnectRef intact so auto-retry can continue
        }
      }

      return null;
    },
    []
  );

  const pushToCloud = useCallback(
    async (silent = false, allowRetry = true) => {
      if (savingInFlightRef.current) {
        resaveQueuedRef.current = true;
        return;
      }

      setSyncStatus('syncing');
      setSyncMessage(null);

      const activeSession = await resolveActiveSession(true, true);
      if (!activeSession?.user) {
        setSyncStatus('error');
        hasPendingSaveRef.current = true;
        if (!silent) {
          const health = await checkSupabaseReachable();
          setSyncMessage(health.message);
          onNotify('warning', health.message);
        } else {
          setSyncMessage('Menunggu koneksi database...');
        }
        return;
      }

      savingInFlightRef.current = true;
      hasPendingSaveRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      try {
        const actor = formatDisplayUsername(activeSession.user, SINGLE_ACCOUNT_USERNAME);
        const res = await saveCloudWorkspace(stateRef.current, actor);

        if (res.ok) {
          setSyncStatus('synced');
          setLastSyncedAt(res.updatedAt || new Date().toISOString());
          setLastSyncedBy(actor);
          if (!silent) {
            onNotify('success', 'Data berhasil disimpan ke database (Supabase).');
          }
        } else if (res.tableMissing) {
          resaveQueuedRef.current = false;
          setSyncStatus('table-missing');
          setSyncMessage(res.message || 'Tabel sinkronisasi belum tersedia.');
          if (!silent) {
            onNotify('warning', 'Tabel sinkronisasi di database belum tersedia.');
          }
        } else {
          setSyncStatus('error');
          hasPendingSaveRef.current = true;
          setSyncMessage(res.message || 'Gagal menyimpan ke database.');
          if (allowRetry) {
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              void pushToCloud(true, false);
            }, 3000);
          }
          if (!silent) {
            onNotify('warning', res.message || 'Gagal menyimpan ke database.');
          }
        }
      } finally {
        savingInFlightRef.current = false;
        if (resaveQueuedRef.current) {
          resaveQueuedRef.current = false;
          void pushToCloud(true, allowRetry);
        }
      }
    },
    [resolveActiveSession, onNotify]
  );

  const pullFromCloud = useCallback(
    async (silent = false) => {
      setSyncStatus('syncing');
      setSyncMessage(null);

      const activeSession = await resolveActiveSession(true, false);
      if (!activeSession?.user) {
        setSyncStatus('error');
        if (!silent) {
          const health = await checkSupabaseReachable();
          setSyncMessage(health.message);
          onNotify('warning', health.message);
        }
        return;
      }

      try {
        const res = await fetchCloudWorkspace();

        if (res.status === 'table-missing') {
          setSyncStatus('table-missing');
          setSyncMessage(res.message || 'Tabel sinkronisasi belum tersedia.');
          if (!silent) {
            onNotify('warning', 'Tabel sinkronisasi di database belum tersedia.');
          }
          return;
        }

        if (res.status === 'error') {
          setSyncStatus('error');
          setSyncMessage(res.message || 'Gagal mengambil data dari database.');
          if (!silent) {
            onNotify('warning', res.message || 'Gagal memuat data dari database.');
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
            initialPullDoneRef.current = true;
            if (!silent) {
              onNotify('success', 'Data berhasil dimuat dari database (Supabase).');
            }
            return;
          }
        }

        // If cloud was empty, initialize cloud with current workspace state
        const actor = formatDisplayUsername(activeSession.user, SINGLE_ACCOUNT_USERNAME);
        const saved = await saveCloudWorkspace(stateRef.current, actor);
        if (saved.ok) {
          setSyncStatus('synced');
          setLastSyncedAt(saved.updatedAt || new Date().toISOString());
          setLastSyncedBy(actor);
          initialPullDoneRef.current = true;
          if (!silent) {
            onNotify('success', 'Data awal berhasil disimpan otomatis ke database.');
          }
        } else if (saved.tableMissing) {
          setSyncStatus('table-missing');
          setSyncMessage(saved.message || 'Tabel sinkronisasi belum tersedia.');
        } else {
          setSyncStatus('error');
          setSyncMessage(saved.message || 'Gagal menyimpan data ke database.');
        }
      } finally {
        initialPullDoneRef.current = true;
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
        pendingReconnectRef.current = null;
        setLoggedInUsername(formatDisplayUsername(nextSession.user, SINGLE_ACCOUNT_USERNAME));
      } else if (event === 'SIGNED_OUT') {
        clearTimers();
        pendingReconnectRef.current = null;
        hasPendingSaveRef.current = false;
        resaveQueuedRef.current = false;
        pullAttemptedForUserRef.current = null;
        initialPullDoneRef.current = false;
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

  // Initial pull once session is active
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (pullAttemptedForUserRef.current === userId) return;
    pullAttemptedForUserRef.current = userId;
    void pullFromCloud(true);
  }, [session?.user?.id, pullFromCloud]);

  // Debounced auto-save on state change
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!initialPullDoneRef.current && session?.user?.id) return;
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
  }, [state, isAuthenticated, session?.user?.id, syncStatus, pushToCloud]);

  // Periodic heartbeat / automatic retry for unsaved changes
  useEffect(() => {
    if (!isAuthenticated) return;

    const intervalId = window.setInterval(() => {
      if (hasPendingSaveRef.current || syncStatus === 'error') {
        void pushToCloud(true, false);
      }
    }, 15000);

    const handleOnlineOrFocus = () => {
      if (hasPendingSaveRef.current || syncStatus === 'error') {
        void pushToCloud(true, false);
      }
    };

    window.addEventListener('online', handleOnlineOrFocus);
    window.addEventListener('focus', handleOnlineOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnlineOrFocus);
      window.removeEventListener('focus', handleOnlineOrFocus);
    };
  }, [isAuthenticated, syncStatus, pushToCloud]);

  // Flush pending changes immediately on visibility hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && hasPendingSaveRef.current) {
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
        pendingReconnectRef.current = null;
        sessionRef.current = result.session;
        setSession(result.session);
        pullAttemptedForUserRef.current = result.session.user.id;
        void pullFromCloud(true);
      } else {
        pendingReconnectRef.current = () =>
          authenticateSingleAccountWithSupabase(username, password);
        sessionRef.current = null;
        setSession(null);
        setSyncStatus('error');
        setSyncMessage(
          result.warning || 'Server database belum merespons. Data tersimpan di perangkat ini.'
        );
        onNotify(
          'warning',
          result.warning ||
            'Masuk dalam mode lokal sementara karena server database belum merespons. Perubahan akan otomatis tersimpan saat server aktif.'
        );
      }

      return { ok: true };
    },
    [pullFromCloud, onNotify]
  );

  const signOut = useCallback(async () => {
    clearTimers();
    if (hasPendingSaveRef.current && sessionRef.current?.user) {
      await pushToCloud(true, false);
    }
    pendingReconnectRef.current = null;
    pullAttemptedForUserRef.current = null;
    initialPullDoneRef.current = false;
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
