"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, ShieldAlert } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { AdminDashboard } from "@/components/AdminDashboard";

const TOKEN_STORAGE_KEY = "admin_token";

type AdminSession = {
  token: string;
  username: string;
  passwordProtected: boolean;
};

export default function AdminPage() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [username, setUsername] = useState("root");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyStoredSession() {
      const storedToken = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken || !API_BASE_URL) {
        if (active) setCheckingSession(false);
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/me`, {
          headers: {
            Authorization: `Bearer ${storedToken}`,
          },
          cache: "no-store",
        });

        if (!res.ok) {
          window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          return;
        }

        const data = (await res.json()) as {
          user?: { username?: string };
          passwordProtected?: boolean;
        };

        if (active && data.user?.username) {
          setSession({
            token: storedToken,
            username: data.user.username,
            passwordProtected: Boolean(data.passwordProtected),
          });
        }
      } catch {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    void verifyStoredSession();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!API_BASE_URL) {
      setError("آدرس سرور API پیکربندی نشده است.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: { username?: string };
        passwordProtected?: boolean;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user?.username) {
        setError(data.error || "ورود ناموفق بود.");
        return;
      }

      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setSession({
        token: data.token,
        username: data.user.username,
        passwordProtected: Boolean(data.passwordProtected),
      });
      setPassword("");
    } catch {
      setError("خطا در برقراری ارتباط با سرور.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSignOut() {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setSession(null);
    setPassword("");
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          <span>در حال بررسی نشست مدیر...</span>
        </div>
      </div>
    );
  }

  if (session) {
    return (
      <AdminDashboard
        token={session.token}
        adminUsername={session.username}
        passwordProtected={session.passwordProtected}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/3 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md space-y-6 rounded-2xl border border-white/10 bg-slate-900/80 p-8 shadow-2xl backdrop-blur">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">ورود به پنل ادمین</h1>
          <p className="mt-1.5 text-xs text-slate-400">
            برای مشاهده و مدیریت ثبت‌نام‌ها وارد شوید
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              نام کاربری
            </label>
            <input
              id="username"
              name="username"
              type="text"
              dir="ltr"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="root"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-left text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              رمز عبور
            </label>
            <input
              id="password"
              name="password"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="در حالت موقت خالی بگذارید"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-left text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                در حال بررسی...
              </>
            ) : (
              "ورود به پنل"
            )}
          </button>
        </form>

        <div className="border-t border-white/10 pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-emerald-400"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به فرم ثبت‌نام
          </Link>
        </div>
      </div>
    </div>
  );
}
