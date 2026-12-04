import { createClient, Session, SupportedStorage, User } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env?.VITE_SUPABASE_URL || 'https://gieniwaapzaeiikqaeso.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_7s2oqC0RFDalbq6nx-JbHQ_7C0zFw7m';

export const SINGLE_ACCOUNT_USERNAME = 'gp';
export const USERNAME_EMAIL_DOMAIN = 'shiftflow-ops.app';
export const SINGLE_ACCOUNT_EMAIL = `${SINGLE_ACCOUNT_USERNAME}@${USERNAME_EMAIL_DOMAIN}`;

const CREDENTIAL_NAMESPACE = 'shiftflow-ops-v1';
// Salted SHA-256 digest of "<namespace>:gp:<password>"
const GP_CREDENTIAL_DIGEST =
  'd0977bf5144efdcaf56f354f44a939db13efb5b555aef0d45b9de7a99205a613';

const SUPABASE_FETCH_TIMEOUT_MS = 20000;

// Keep Supabase Auth tokens strictly in JS memory (never written to localStorage/sessionStorage).
const inMemoryTokenStore = new Map<string, string>();
const memoryAuthStorage: SupportedStorage = {
  getItem: (key: string) => inMemoryTokenStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    inMemoryTokenStore.set(key, value);
  },
  removeItem: (key: string) => {
    inMemoryTokenStore.delete(key);
  },
};

function formatServerStatusMessage(status: number): string {
  if (status === 521 || status === 522 || status === 523 || status === 503 || status === 504) {
    return `Server Supabase tidak merespons (HTTP ${status}). Pastikan project Supabase aktif (tidak Paused) dan coba lagi.`;
  }
  return `Koneksi ke server database sedang bermasalah (HTTP ${status}).`;
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = globalThis.setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(input, {
      ...init,
      signal: controller.signal,
    });

    if (!response.ok) {
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        // Normalize Cloudflare 521/522/5xx HTML bodies to JSON so supabase-js never throws JSON parse errors.
        return new Response(
          JSON.stringify({
            message: formatServerStatusMessage(response.status),
          }),
          {
            status: response.status,
            statusText: response.statusText || 'Server Error',
            headers: { 'content-type': 'application/json' },
          }
        );
      }
    }

    return response;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Koneksi ke server Supabase timeout. Pastikan project Supabase aktif dan jaringan normal.'
      );
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: memoryAuthStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  global: {
    fetch: fetchWithTimeout,
  },
});

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function encodeUtf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const utf8 = unescape(encodeURIComponent(text));
  const out = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i += 1) {
    out[i] = utf8.charCodeAt(i);
  }
  return out;
}

export function sha256Hex(input: string): string {
  const bytes = encodeUtf8Bytes(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function verifySingleAccountCredentials(
  usernameInput: string,
  passwordInput: string
): { valid: boolean; normalizedUsername: string; error?: string } {
  const trimmed = usernameInput.trim();
  if (!trimmed) {
    return { valid: false, normalizedUsername: '', error: 'Username wajib diisi.' };
  }
  if (!passwordInput) {
    return { valid: false, normalizedUsername: '', error: 'Password wajib diisi.' };
  }

  const normalized = trimmed.toLowerCase();
  const digest = sha256Hex(`${CREDENTIAL_NAMESPACE}:${normalized}:${passwordInput}`);
  const isValid =
    normalized === SINGLE_ACCOUNT_USERNAME && timingSafeEqualHex(digest, GP_CREDENTIAL_DIGEST);

  if (!isValid) {
    return {
      valid: false,
      normalizedUsername: normalized,
      error: 'Username atau password salah.',
    };
  }

  return {
    valid: true,
    normalizedUsername: SINGLE_ACCOUNT_USERNAME,
  };
}

export interface SingleAccountAuthResult {
  ok: boolean;
  username?: string;
  session?: Session | null;
  mode?: 'supabase' | 'local-fallback';
  error?: string;
  warning?: string;
}

export async function authenticateSingleAccountWithSupabase(
  usernameInput: string,
  passwordInput: string
): Promise<SingleAccountAuthResult> {
  const check = verifySingleAccountCredentials(usernameInput, passwordInput);
  if (!check.valid) {
    return { ok: false, error: check.error || 'Username atau password salah.' };
  }

  try {
    const signInRes = await supabase.auth.signInWithPassword({
      email: SINGLE_ACCOUNT_EMAIL,
      password: passwordInput,
    });

    if (signInRes.data.session) {
      return {
        ok: true,
        username: SINGLE_ACCOUNT_USERNAME,
        session: signInRes.data.session,
        mode: 'supabase',
      };
    }

    const msg = (signInRes.error?.message || '').toLowerCase();
    const isMissingAccount =
      msg.includes('invalid login credentials') || msg.includes('user not found');

    if (isMissingAccount) {
      const signUpRes = await supabase.auth.signUp({
        email: SINGLE_ACCOUNT_EMAIL,
        password: passwordInput,
        options: {
          data: {
            username: SINGLE_ACCOUNT_USERNAME,
          },
        },
      });

      if (signUpRes.data.session) {
        return {
          ok: true,
          username: SINGLE_ACCOUNT_USERNAME,
          session: signUpRes.data.session,
          mode: 'supabase',
        };
      }

      if ((signUpRes.error?.message || '').toLowerCase().includes('already registered')) {
        const retryRes = await supabase.auth.signInWithPassword({
          email: SINGLE_ACCOUNT_EMAIL,
          password: passwordInput,
        });
        if (retryRes.data.session) {
          return {
            ok: true,
            username: SINGLE_ACCOUNT_USERNAME,
            session: retryRes.data.session,
            mode: 'supabase',
          };
        }
      }
    }

    return {
      ok: true,
      username: SINGLE_ACCOUNT_USERNAME,
      session: null,
      mode: 'local-fallback',
      warning:
        signInRes.error?.message ||
        'Masuk dalam mode lokal sementara karena server cloud belum merespons.',
    };
  } catch (err) {
    return {
      ok: true,
      username: SINGLE_ACCOUNT_USERNAME,
      session: null,
      mode: 'local-fallback',
      warning:
        err instanceof Error
          ? err.message
          : 'Masuk dalam mode lokal sementara karena jaringan sedang bermasalah.',
    };
  }
}

export async function checkSupabaseReachable(): Promise<{
  reachable: boolean;
  message: string;
}> {
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
    });
    if (res.ok) {
      return {
        reachable: true,
        message:
          'Server Supabase sudah aktif kembali. Silakan klik Keluar lalu Masuk kembali untuk menyambungkan sesi cloud.',
      };
    }
    return {
      reachable: false,
      message: formatServerStatusMessage(res.status),
    };
  } catch (err) {
    return {
      reachable: false,
      message:
        err instanceof Error
          ? err.message
          : 'Server Supabase tidak dapat dihubungi. Pastikan project Supabase aktif dan koneksi internet normal.',
    };
  }
}

export function formatDisplayUsername(
  user: User | null,
  fallbackUsername?: string | null
): string {
  if (!user) return fallbackUsername || '';
  const metaUsername =
    typeof user.user_metadata?.username === 'string'
      ? user.user_metadata.username.trim()
      : '';
  if (metaUsername) return metaUsername;

  const email = user.email || '';
  if (email.endsWith(`@${USERNAME_EMAIL_DOMAIN}`)) {
    return email.slice(0, -(USERNAME_EMAIL_DOMAIN.length + 1));
  }
  return fallbackUsername || email || SINGLE_ACCOUNT_USERNAME;
}
