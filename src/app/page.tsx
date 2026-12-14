import { MessageSquare, Phone, Trophy } from "lucide-react";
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
                ثبت اطلاعات بازیکنان و وضعیت بیمه ورزشی
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            فرم ثبت‌نام ورزشکار
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            لطفاً اطلاعات هویتی، تیم و وضعیت بیمه ورزشی خود را با دقت وارد
            نمایید.
          </p>
        </div>

        <div className="mb-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/70 px-5 py-4 backdrop-blur sm:flex-row">
          <div className="text-center text-sm text-slate-200 sm:text-right">
            <span className="text-slate-400">مسئول سالن ورزشی: </span>
            <span className="font-semibold text-white">حامد دهقان</span>{" "}
            <span dir="ltr" className="font-mono text-xs text-emerald-300">
              (09363410972)
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="tel:09363410972"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/25"
            >
              <Phone className="h-3.5 w-3.5" />
              تماس
            </a>
            <a
              href="sms:09363410972"
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              پیام
            </a>
          </div>
        </div>

        <RegistrationForm />
      </main>
    </div>
  );
}
