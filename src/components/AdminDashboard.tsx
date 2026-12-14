"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Download,
  Eye,
  Home,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { SignOutButton } from "./SignOutButton";

type RegistrationItem = {
  id: string;
  fullName: string;
  nationalId: string;
  phone: string;
  teamName: string;
  hasSportsInsurance: boolean;
  hasInsuranceCard: boolean;
  insuranceCardMime: string | null;
  insuranceCardSize: number | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  updatedAt: string;
};

type Stats = {
  total: number;
  insured: number;
  uninsured: number;
  pending: number;
  approved: number;
  rejected: number;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

const STATUS_BADGES: Record<
  RegistrationItem["status"],
  { label: string; className: string }
> = {
  pending: {
    label: "در انتظار بررسی",
    className: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  },
  approved: {
    label: "تایید شده",
    className: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
  rejected: {
    label: "رد شده",
    className: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  },
};

export function AdminDashboard({
  adminEmail,
  adminName,
}: {
  adminEmail: string;
  adminName?: string | null;
}) {
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    insured: 0,
    uninsured: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [insuranceFilter, setInsuranceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [viewingCard, setViewingCard] = useState<{
    id: string;
    fullName: string;
  } | null>(null);
  const [cardError, setCardError] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        insurance: insuranceFilter,
        status: statusFilter,
      });
      if (debouncedQuery.trim()) {
        params.set("q", debouncedQuery.trim());
      }

      const res = await fetch(
        `/api/admin/registrations?${params.toString()}`,
        { cache: "no-store" },
      );

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(errBody.error || "خطا در دریافت لیست ثبت‌نام‌ها.");
        return;
      }

      const data = (await res.json()) as {
        items: RegistrationItem[];
        stats: Stats;
        pagination: Pagination;
      };
      setItems(data.items);
      setStats(data.stats);
      setPagination(data.pagination);
    } catch {
      setError("خطا در برقراری ارتباط با سرور.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, insuranceFilter, page, statusFilter]);

  useEffect(() => {
    void fetchRegistrations();
  }, [fetchRegistrations]);

  async function updateStatus(
    id: string,
    status: RegistrationItem["status"],
  ) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/registrations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(errBody.error || "خطا در به‌روزرسانی وضعیت.");
        return;
      }

      await fetchRegistrations();
    } catch {
      setError("خطا در به‌روزرسانی وضعیت.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: RegistrationItem) {
    const confirmed = window.confirm(
      `آیا از حذف ثبت‌نام «${item.fullName}» (کد ملی ${item.nationalId}) اطمینان دارید؟`,
    );
    if (!confirmed) return;

    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/registrations/${item.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(errBody.error || "خطا در حذف رکورد.");
        return;
      }
      await fetchRegistrations();
    } catch {
      setError("خطا در حذف رکورد.");
    } finally {
      setBusyId(null);
    }
  }

  const exportParams = new URLSearchParams({
    insurance: insuranceFilter,
    status: statusFilter,
  });
  if (debouncedQuery.trim()) {
    exportParams.set("q", debouncedQuery.trim());
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">
                پنل مدیریت ثبت‌نام ورزشکاران
              </h1>
              <p className="text-xs text-slate-400">
                مدیر فعال:{" "}
                <span className="text-slate-200">
                  {adminName || adminEmail}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <Home className="h-4 w-4" />
              فرم ثبت‌نام
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Stats cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>کل ثبت‌نام‌ها</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-white">
              {stats.total.toLocaleString("fa-IR")}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/20 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span>دارای بیمه ورزشی</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-emerald-400">
              {stats.insured.toLocaleString("fa-IR")}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-500/20 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-amber-300">
              <span>در انتظار بررسی</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-amber-400">
              {stats.pending.toLocaleString("fa-IR")}
            </div>
          </div>

          <div className="rounded-2xl border border-cyan-500/20 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-cyan-300">
              <span>تایید شده</span>
              <Check className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-cyan-400">
              {stats.approved.toLocaleString("fa-IR")}
            </div>
          </div>
        </section>

        {/* Filters & Actions */}
        <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو بر اساس نام، کد ملی، موبایل یا نام تیم..."
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-2 pr-10 pl-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <select
              aria-label="فیلتر بیمه ورزشی"
              value={insuranceFilter}
              onChange={(e) => {
                setInsuranceFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">همه وضعیت‌های بیمه</option>
              <option value="yes">دارای بیمه ورزشی</option>
              <option value="no">بدون بیمه ورزشی</option>
            </select>

            <select
              aria-label="فیلتر وضعیت بررسی"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">همه وضعیت‌های بررسی</option>
              <option value="pending">در انتظار بررسی</option>
              <option value="approved">تایید شده</option>
              <option value="rejected">رد شده</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchRegistrations()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              بروزرسانی
            </button>

            <a
              href={`/api/admin/registrations/export?${exportParams.toString()}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Download className="h-4 w-4" />
              خروجی CSV
            </a>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Table */}
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-right text-sm">
              <thead className="border-b border-white/10 bg-slate-950/60 text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-3.5 font-medium">نام و نام خانوادگی</th>
                  <th className="px-4 py-3.5 font-medium">کد ملی</th>
                  <th className="px-4 py-3.5 font-medium">شماره تماس</th>
                  <th className="px-4 py-3.5 font-medium">نام تیم</th>
                  <th className="px-4 py-3.5 font-medium">بیمه ورزشی</th>
                  <th className="px-4 py-3.5 font-medium">وضعیت</th>
                  <th className="px-4 py-3.5 font-medium">تاریخ ثبت</th>
                  <th className="px-4 py-3.5 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loading && items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-slate-400"
                    >
                      <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-400" />
                      <p className="mt-2 text-xs">در حال بارگذاری اطلاعات...</p>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-sm text-slate-400"
                    >
                      هیچ موردی مطابق با فیلترهای انتخاب‌شده یافت نشد.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const badge = STATUS_BADGES[item.status];
                    const isBusy = busyId === item.id;
                    return (
                      <tr
                        key={item.id}
                        className="transition hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3.5 font-medium text-white">
                          {item.fullName}
                        </td>
                        <td
                          dir="ltr"
                          className="px-4 py-3.5 text-right font-mono text-xs text-slate-300"
                        >
                          {item.nationalId}
                        </td>
                        <td
                          dir="ltr"
                          className="px-4 py-3.5 text-right font-mono text-xs text-slate-300"
                        >
                          {item.phone}
                        </td>
                        <td className="px-4 py-3.5 text-slate-200">
                          {item.teamName}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                item.hasSportsInsurance
                                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                                  : "border-slate-600/50 bg-slate-800 text-slate-400"
                              }`}
                            >
                              {item.hasSportsInsurance ? "دارد" : "ندارد"}
                            </span>
                            {item.hasInsuranceCard && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCardError(false);
                                  setViewingCard({
                                    id: item.id,
                                    fullName: item.fullName,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-xs text-cyan-300 transition hover:bg-cyan-500/20"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                کارت بیمه
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString("fa-IR", {
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy || item.status === "approved"}
                              title="تایید"
                              onClick={() => updateStatus(item.id, "approved")}
                              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-35"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || item.status === "rejected"}
                              title="رد"
                              onClick={() => updateStatus(item.id, "rejected")}
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-1.5 text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-35"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              title="حذف"
                              onClick={() => handleDelete(item)}
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-35"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-slate-400">
              <span>
                صفحه {pagination.page.toLocaleString("fa-IR")} از{" "}
                {pagination.totalPages.toLocaleString("fa-IR")} (
                {pagination.total.toLocaleString("fa-IR")} مورد)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-slate-200 hover:bg-white/5 disabled:opacity-40"
                >
                  قبلی
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-slate-200 hover:bg-white/5 disabled:opacity-40"
                >
                  بعدی
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Secure Insurance Card Modal */}
      {viewingCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setViewingCard(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                تصویر کارت بیمه ورزشی — {viewingCard.fullName}
              </h2>
              <button
                type="button"
                onClick={() => setViewingCard(null)}
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950 p-2">
              {cardError ? (
                <p className="text-sm text-rose-300">
                  خطا در بارگذاری تصویر کارت بیمه.
                </p>
              ) : (
                <img
                  src={`/api/admin/registrations/${viewingCard.id}/insurance-card`}
                  alt={`کارت بیمه ورزشی ${viewingCard.fullName}`}
                  onError={() => setCardError(true)}
                  className="max-h-[70vh] w-auto rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
