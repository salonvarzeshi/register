import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldOff } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import { AdminDashboard } from "@/components/AdminDashboard";
import { SignOutButton } from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await requireAdmin();

  if (!admin.ok) {
    if (admin.status === 401) {
      redirect("/admin/login");
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-900/80 p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <ShieldOff className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">
            دسترسی غیرمجاز (403)
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            حساب کاربری شما دارای نقش مدیر (admin) نیست و اجازه مشاهده پنل
            مدیریت را ندارد.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <SignOutButton />
            <Link
              href="/"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              بازگشت به صفحه اصلی
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminDashboard
      adminEmail={admin.user.email}
      adminName={admin.user.name}
    />
  );
}
