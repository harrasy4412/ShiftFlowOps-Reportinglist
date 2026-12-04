import React, { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  User,
  UserPlus,
} from 'lucide-react';
import {
  SUPABASE_SETUP_SQL,
  SUPABASE_URL,
  resolveLoginEmail,
} from '../lib/supabaseClient';
import { supabase } from '../lib/supabaseClient';

interface LoginViewProps {
  onAuthSuccess: (session: Session) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const projectHost = (() => {
    try {
      return new URL(SUPABASE_URL).host;
    } catch {
      return SUPABASE_URL;
    }
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    let resolved: { email: string; username: string };
    try {
      resolved = resolveLoginEmail(username);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Username tidak valid.');
      return;
    }

    if (!password) {
      setErrorMsg('Password wajib diisi.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setErrorMsg('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi password tidak sama.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: resolved.email,
          password,
        });
        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes('invalid login credentials')) {
            setErrorMsg(
              'Username atau password salah. Pastikan akun sudah dibuat di Supabase Authentication.'
            );
          } else if (msg.includes('email not confirmed')) {
            setErrorMsg(
              'Akun belum dikonfirmasi. Buka Supabase Dashboard -> Authentication -> Users untuk konfirmasi, atau matikan "Confirm email" di Email Provider.'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }
        if (data.session) {
          onAuthSuccess(data.session);
        } else {
          setErrorMsg('Sesi login tidak ditemukan. Silakan coba lagi.');
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: resolved.email,
          password,
          options: {
            data: {
              username: resolved.username,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          onAuthSuccess(data.session);
          return;
        }
        setMode('signin');
        setConfirmPassword('');
        setInfoMsg(
          `Akun "${resolved.username}" (${resolved.email}) terdaftar. Jika konfirmasi email aktif di Supabase, konfirmasi user di Supabase Dashboard -> Authentication -> Users (atau matikan "Confirm email"), lalu masuk dengan username & password tersebut.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungi server Supabase.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      setErrorMsg('Browser menolak akses clipboard. Silakan salin SQL secara manual.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
            <Database className="h-3.5 w-3.5 text-[#0F4C81]" />
            <span className="font-mono-num">{projectHost}</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            ShiftFlow Ops
          </h1>
          <p className="text-xs text-slate-500">
            Masuk dengan username dan password untuk mengakses jadwal shift &amp; sinkronisasi Supabase.
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          {/* Mode Toggle */}
          <div className="grid grid-cols-2 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Daftar Akun
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username (cth: admin)"
                  className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Masukkan username singkat (otomatis dipetakan ke akun ShiftFlow) atau email terdaftar.
              </p>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="login-confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Ulangi Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Konfirmasi password"
                    className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-50 transition-colors"
            >
              {mode === 'signin' ? (
                <>
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Memeriksa Akun...' : 'Masuk'}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'Mendaftarkan...' : 'Buat Akun'}
                </>
              )}
            </button>
          </form>

          {/* Toggle Setup Guide */}
          <div className="border-t border-slate-100 pt-3 text-center">
            <button
              type="button"
              onClick={() => setShowSetupGuide((v) => !v)}
              className="text-[11px] font-medium text-[#0F4C81] hover:underline"
            >
              {showSetupGuide
                ? 'Tutup panduan setup Supabase'
                : 'Pertama kali? Lihat panduan setup tabel & user Supabase'}
            </button>
          </div>

          {showSetupGuide && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Setup 1x di Supabase Dashboard
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  {copiedSql ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Salin SQL
                    </>
                  )}
                </button>
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600">
                <li>
                  Buka <strong>SQL Editor</strong> di Supabase, tempel &amp; jalankan SQL di bawah untuk tabel sinkronisasi bersama.
                </li>
                <li>
                  Untuk login langsung pakai username (tanpa verifikasi email), matikan{' '}
                  <strong>Confirm email</strong> di <em>Authentication → Providers → Email</em>, atau tambah user manual di{' '}
                  <em>Authentication → Users</em> (contoh: <code className="font-mono-num">admin@shiftflow-ops.app</code>).
                </li>
              </ol>
              <pre className="max-h-40 overflow-auto rounded border border-slate-200 bg-white p-2.5 text-[10px] font-mono-num text-slate-700">
                {SUPABASE_SETUP_SQL}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
