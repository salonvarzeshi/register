"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { registrationFieldsSchema } from "@/lib/validation";

type FieldErrors = Partial<
  Record<
    "fullName" | "nationalId" | "phone" | "teamName" | "hasSportsInsurance",
    string
  >
>;

type PendingConfirmData = {
  fullName: string;
  nationalId: string;
  phone: string;
  teamName: string;
  hasSportsInsurance: boolean;
};

export function RegistrationForm() {
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [phone, setPhone] = useState("");
  const [teamName, setTeamName] = useState("");
  const [hasInsurance, setHasInsurance] = useState<"yes" | "no" | "">("");
  const [websiteHoneypot, setWebsiteHoneypot] = useState("");

  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleInsuranceChange(value: "yes" | "no") {
    setHasInsurance(value);
    setFieldErrors((prev) => ({ ...prev, hasSportsInsurance: undefined }));
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!hasInsurance) {
      setFieldErrors({
        hasSportsInsurance: "لطفاً وضعیت بیمه ورزشی خود را مشخص کنید.",
      });
      return;
    }

    const parsed = registrationFieldsSchema.safeParse({
      fullName,
      nationalId,
      phone,
      teamName,
      hasSportsInsurance: hasInsurance === "yes",
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      const mapped: FieldErrors = {};
      for (const [k, v] of Object.entries(flattened)) {
        const msg = Array.isArray(v) ? v[0] : v;
        if (msg) mapped[k as keyof FieldErrors] = msg;
      }
      setFieldErrors(mapped);
      const firstError = Object.values(mapped)[0];
      if (firstError) {
        setErrorMessage(firstError);
      }
      return;
    }

    setPendingConfirm(parsed.data);
  }

  async function handleConfirmedSubmit() {
    if (!pendingConfirm) return;

    setErrorMessage(null);
    if (!API_BASE_URL) {
      setPendingConfirm(null);
      setErrorMessage("آدرس سرور API پیکربندی نشده است.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/registrations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: pendingConfirm.fullName,
          nationalId: pendingConfirm.nationalId,
          phone: pendingConfirm.phone,
          teamName: pendingConfirm.teamName,
          hasSportsInsurance: pendingConfirm.hasSportsInsurance,
          website: websiteHoneypot,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        fieldErrors?: Record<string, string[] | string>;
      };

      if (!res.ok) {
        if (data.fieldErrors) {
          const mapped: FieldErrors = {};
          for (const [k, v] of Object.entries(data.fieldErrors)) {
            const msg = Array.isArray(v) ? v[0] : v;
            if (msg) mapped[k as keyof FieldErrors] = msg;
          }
          setFieldErrors(mapped);
        }
        setPendingConfirm(null);
        setErrorMessage(
          data.error || "ثبت اطلاعات با خطا مواجه شد. لطفاً مجدداً تلاش کنید.",
        );
        return;
      }

      setPendingConfirm(null);
      setSuccessMessage(data.message || "ثبت‌نام شما با موفقیت انجام شد.");
      setFullName("");
      setNationalId("");
      setPhone("");
      setTeamName("");
      setHasInsurance("");
    } catch {
      setPendingConfirm(null);
      setErrorMessage("خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successMessage) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-8 text-center shadow-2xl shadow-emerald-950/20 backdrop-blur">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h3 className="mt-5 text-xl font-bold text-white">{successMessage}</h3>
        <div className="mt-7">
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-slate-800 px-6 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-700 hover:text-slate-100"
          >
            بازگشت
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="space-y-6 rounded-2xl border border-white/10 bg-slate-900/80 p-6 shadow-2xl backdrop-blur sm:p-8"
      >
        {/* Honeypot anti-bot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={websiteHoneypot}
            onChange={(e) => setWebsiteHoneypot(e.target.value)}
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="fullName"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              نام و نام خانوادگی <span className="text-rose-400">*</span>
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثلاً: علی محمدی"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            {fieldErrors.fullName && (
              <p className="mt-1.5 text-xs text-rose-400">
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="nationalId"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              کد ملی <span className="text-rose-400">*</span>
            </label>
            <input
              id="nationalId"
              name="nationalId"
              type="text"
              inputMode="numeric"
              dir="ltr"
              required
              maxLength={10}
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              placeholder="0012345678"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-left font-mono text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            {fieldErrors.nationalId && (
              <p className="mt-1.5 text-xs text-rose-400">
                {fieldErrors.nationalId}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              شماره تماس <span className="text-rose-400">*</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              required
              maxLength={15}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09123456789"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-left font-mono text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            {fieldErrors.phone && (
              <p className="mt-1.5 text-xs text-rose-400">
                {fieldErrors.phone}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="teamName"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              نام تیم <span className="text-rose-400">*</span>
            </label>
            <input
              id="teamName"
              name="teamName"
              type="text"
              required
              maxLength={120}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="مثلاً: عقاب تهران"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
            {fieldErrors.teamName && (
              <p className="mt-1.5 text-xs text-rose-400">
                {fieldErrors.teamName}
              </p>
            )}
          </div>
        </div>

        <div>
          <span className="mb-2.5 block text-sm font-medium text-slate-200">
            آیا بیمه ورزشی معتبر دارید؟ <span className="text-rose-400">*</span>
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleInsuranceChange("yes")}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-right transition ${
                hasInsurance === "yes"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-200 ring-2 ring-emerald-500/25"
                  : "border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25"
              }`}
            >
              <div>
                <div className="text-sm font-semibold">بله، بیمه ورزشی دارم</div>
                <div className="mt-0.5 text-xs text-slate-400">
                  دارای بیمه ورزشی معتبر
                </div>
              </div>
              <ShieldCheck
                className={`h-5 w-5 ${
                  hasInsurance === "yes" ? "text-emerald-400" : "text-slate-500"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => handleInsuranceChange("no")}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-right transition ${
                hasInsurance === "no"
                  ? "border-amber-500 bg-amber-500/15 text-amber-200 ring-2 ring-amber-500/25"
                  : "border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25"
              }`}
            >
              <div>
                <div className="text-sm font-semibold">
                  خیر، بیمه ورزشی ندارم
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  ثبت بدون بیمه ورزشی
                </div>
              </div>
              <ShieldAlert
                className={`h-5 w-5 ${
                  hasInsurance === "no" ? "text-amber-400" : "text-slate-500"
                }`}
              />
            </button>
          </div>
          {fieldErrors.hasSportsInsurance && (
            <p className="mt-1.5 text-xs text-rose-400">
              {fieldErrors.hasSportsInsurance}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          ثبت اطلاعات
        </button>
      </form>

      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <h3
              id="confirm-dialog-title"
              className="text-lg font-bold text-white"
            >
              آیا از صحت اطلاعات خود اطمینان دارید؟
            </h3>
            <p className="mt-1.5 text-xs text-slate-400">
              لطفاً اطلاعات زیر را قبل از ثبت نهایی بررسی کنید:
            </p>

            <dl className="mt-5 space-y-3 rounded-xl border border-white/10 bg-slate-950/70 p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">نام و نام خانوادگی:</dt>
                <dd className="font-medium text-white">
                  {pendingConfirm.fullName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">کد ملی:</dt>
                <dd dir="ltr" className="font-mono text-white">
                  {pendingConfirm.nationalId}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">شماره تماس:</dt>
                <dd dir="ltr" className="font-mono text-white">
                  {pendingConfirm.phone}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">نام تیم:</dt>
                <dd className="font-medium text-white">
                  {pendingConfirm.teamName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">بیمه ورزشی:</dt>
                <dd
                  className={`font-semibold ${
                    pendingConfirm.hasSportsInsurance
                      ? "text-emerald-400"
                      : "text-amber-300"
                  }`}
                >
                  {pendingConfirm.hasSportsInsurance ? "دارد" : "ندارد"}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
              >
                ویرایش اطلاعات
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmedSubmit()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    در حال ثبت...
                  </>
                ) : (
                  "تایید و ثبت نهایی"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
