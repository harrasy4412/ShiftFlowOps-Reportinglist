import { createClient, SupportedStorage, User } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env?.VITE_SUPABASE_URL || 'https://gieniwaapzaeiikqaeso.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_7s2oqC0RFDalbq6nx-JbHQ_7C0zFw7m';

export const USERNAME_EMAIL_DOMAIN = 'shiftflow-ops.app';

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

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: memoryAuthStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export function resolveLoginEmail(usernameOrEmail: string): {
  email: string;
  username: string;
} {
  const trimmed = usernameOrEmail.trim();
  if (!trimmed) {
    throw new Error('Username is required.');
  }

  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    const parts = lower.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1].includes('.')) {
      throw new Error('Format email/username tidak valid.');
    }
    return {
      email: lower,
      username: parts[0],
    };
  }

  const normalized = trimmed.toLowerCase();
  if (!/^[a-z0-9._-]{2,48}$/.test(normalized)) {
    throw new Error(
      'Username hanya boleh berisi huruf, angka, titik (.), garis bawah (_), atau tanda hubung (-), minimal 2 karakter.'
    );
  }

  return {
    email: `${normalized}@${USERNAME_EMAIL_DOMAIN}`,
    username: normalized,
  };
}

export function formatDisplayUsername(user: User | null): string {
  if (!user) return '';
  const metaUsername =
    typeof user.user_metadata?.username === 'string'
      ? user.user_metadata.username.trim()
      : '';
  if (metaUsername) return metaUsername;

  const email = user.email || '';
  if (email.endsWith(`@${USERNAME_EMAIL_DOMAIN}`)) {
    return email.slice(0, -(USERNAME_EMAIL_DOMAIN.length + 1));
  }
  return email || 'operator';
}

export const SUPABASE_SETUP_SQL = `-- 1. Tabel sinkronisasi workspace bersama ShiftFlow Ops
create table if not exists public.shiftflow_workspaces (
  workspace_id text primary key,
  payload jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.shiftflow_workspaces enable row level security;

drop policy if exists "Authenticated users can read workspace" on public.shiftflow_workspaces;
create policy "Authenticated users can read workspace"
  on public.shiftflow_workspaces for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can insert workspace" on public.shiftflow_workspaces;
create policy "Authenticated users can insert workspace"
  on public.shiftflow_workspaces for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated users can update workspace" on public.shiftflow_workspaces;
create policy "Authenticated users can update workspace"
  on public.shiftflow_workspaces for update
  to authenticated
  using (true)
  with check (true);
`;
