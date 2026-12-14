import Link from "next/link";
import { ShieldCheck, Trophy } from "lucide-react";
import { RegistrationForm } from "@/components/RegistrationForm";

export default function HomePage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <header className="relative border-b border-white/10 bg-slate-950/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">
                سامانه ثبت‌نام ورزشی
              </h1>
              <p className="text-xs text-slate-400">
                ثبت اطلاعات بازیکنان و مدارک بیمه ورزشی
              </p>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-300"
          >
            <ShieldCheck className="h-4 w-4" />
            پنل مدیریت
          </Link>
        </div>
      </header>

      <main className="relative mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            ثبت‌نام آنلاین و امن
          </span>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            فرم ثبت‌نام ورزشکار
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            لطفاً اطلاعات هویتی، تیم و وضعیت بیمه ورزشی خود را با دقت وارد
            نمایید.
          </p>
        </div>

        <RegistrationForm />
      </main>

      <footer className="relative border-t border-white/10 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <span>اطلاعات شما به‌صورت امن ذخیره و تنها توسط ادمین بررسی می‌شود.</span>
          <Link
            href="/admin"
            className="text-slate-400 underline-offset-4 hover:text-emerald-400 hover:underline"
          >
            ورود به پنل ادمین
          </Link>
        </div>
      </footer>
    </div>
  );
}
