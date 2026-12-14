"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  FileImage,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/api";

type FieldErrors = Partial<
  Record<
    "fullName" | "nationalId" | "phone" | "teamName" | "hasSportsInsurance",
    string
  >
>;

const ALLOWED_CLIENT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function RegistrationForm() {
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [phone, setPhone] = useState("");
  const [teamName, setTeamName] = useState("");
  const [hasInsurance, setHasInsurance] = useState<"yes" | "no" | "">("");
  const [cardFile, setCardFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [websiteHoneypot, setWebsiteHoneypot] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [successInfo, setSuccessInfo] = useState<{
    id: string;
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function clearFile() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setCardFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleInsuranceChange(value: "yes" | "no") {
    setHasInsurance(value);
    setFieldErrors((prev) => ({ ...prev, hasSportsInsurance: undefined }));
    if (value === "no") {
      clearFile();
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null);
    const file = e.target.files?.[0];
    if (!file) {
      clearFile();
      return;
    }

    if (!ALLOWED_CLIENT_TYPES.includes(file.type)) {
      setErrorMessage("فقط فرمت‌های JPG، PNG یا WebP مجاز هستند.");
      clearFile();
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage("حجم عکس کارت بیمه نباید بیش از ۵ مگابایت باشد.");
      clearFile();
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setCardFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!hasInsurance) {
      setFieldErrors({
        hasSportsInsurance: "لطفاً وضعیت بیمه ورزشی خود را مشخص کنید.",
      });
      return;
    }

    if (!API_BASE_URL) {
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
          fullName: fullName.trim(),
          nationalId: nationalId.trim(),
          phone: phone.trim(),
          teamName: teamName.trim(),
          hasSportsInsurance: hasInsurance === "yes",
          website: websiteHoneypot,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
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
        setErrorMessage(
          data.error || "ثبت اطلاعات با خطا مواجه شد. لطفاً مجدداً تلاش کنید.",
        );
        return;
      }

      setSuccessInfo({
        id: data.id || "",
        message: data.message || "ثبت‌نام شما با موفقیت انجام شد.",
      });
      setFullName("");
      setNationalId("");
      setPhone("");
      setTeamName("");
      setHasInsurance("");
      clearFile();
    } catch {
      setErrorMessage("خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successInfo) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-8 text-center shadow-2xl shadow-emerald-950/20 backdrop-blur">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h3 className="mt-5 text-xl font-bold text-white">
          {successInfo.message}
        </h3>
        <p className="mt-2 text-sm text-slate-400">
          اطلاعات شما در سامانه ثبت گردید و در صف بررسی مدیریت قرار گرفت.
        </p>
        {successInfo.id && (
          <div className="mt-5 inline-block rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs text-slate-300">
            <span className="ml-2 text-slate-500">کد پیگیری:</span>
            <code dir="ltr" className="font-mono text-emerald-300">
              {successInfo.id}
            </code>
          </div>
        )}
        <div className="mt-7">
          <button
            type="button"
            onClick={() => setSuccessInfo(null)}
            className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            ثبت‌نام فرد جدید
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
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
            <p className="mt-1.5 text-xs text-rose-400">{fieldErrors.phone}</p>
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
                امکان انتخاب تصویر کارت بیمه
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
              <div className="text-sm font-semibold">خیر، بیمه ورزشی ندارم</div>
              <div className="mt-0.5 text-xs text-slate-400">
                ثبت بدون کارت بیمه ورزشی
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

      {hasInsurance === "yes" && (
        <div className="rounded-xl border border-dashed border-white/15 bg-slate-950/50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="insuranceCard"
              className="text-sm font-medium text-slate-200"
            >
              عکس کارت بیمه ورزشی{" "}
              <span className="text-xs text-slate-400">(اختیاری)</span>
            </label>
            {cardFile && (
              <button
                type="button"
                onClick={clearFile}
                className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                حذف فایل
              </button>
            )}
          </div>

          {!cardFile ? (
            <label
              htmlFor="insuranceCard"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-900/60 px-4 py-6 text-center transition hover:border-emerald-500/40 hover:bg-slate-900"
            >
              <UploadCloud className="h-8 w-8 text-emerald-400" />
              <span className="mt-2 text-sm font-medium text-slate-200">
                برای انتخاب تصویر کلیک کنید
              </span>
              <span className="mt-1 text-xs text-slate-400">
                فقط جهت پیش‌نمایش در فرم (در سرور ذخیره نمی‌شود)
              </span>
              <input
                ref={fileInputRef}
                id="insuranceCard"
                name="insuranceCard"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="پیش‌نمایش کارت بیمه ورزشی"
                  className="h-24 w-36 rounded-lg border border-white/10 object-cover"
                />
              )}
              <div className="min-w-0 flex-1 text-xs text-slate-300">
                <div className="flex items-center gap-1.5 font-medium text-emerald-300">
                  <FileImage className="h-4 w-4 shrink-0" />
                  <span className="truncate" dir="ltr">
                    {cardFile.name}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">
                  حجم: {(cardFile.size / 1024).toFixed(0)} کیلوبایت (فقط پیش‌نمایش
                  محلی)
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            در حال ثبت اطلاعات...
          </>
        ) : (
          "ثبت نهایی اطلاعات"
        )}
      </button>
    </form>
  );
}
