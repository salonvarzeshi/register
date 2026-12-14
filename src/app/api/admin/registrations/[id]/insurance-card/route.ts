import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { registrations } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { downloadInsuranceCard } from "@/lib/storage";
import { uuidSchema } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      {
        error:
          admin.status === 401
            ? "احراز هویت الزامی است."
            : "دسترسی غیرمجاز است.",
      },
      { status: admin.status, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "شناسه نامعتبر است." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [row] = await db
    .select({
      insuranceCardKey: registrations.insuranceCardKey,
      insuranceCardMime: registrations.insuranceCardMime,
    })
    .from(registrations)
    .where(eq(registrations.id, id))
    .limit(1);

  if (!row?.insuranceCardKey) {
    return NextResponse.json(
      { error: "تصویر کارت بیمه یافت نشد." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const bytes = await downloadInsuranceCard(row.insuranceCardKey);
  if (!bytes) {
    return NextResponse.json(
      { error: "فایل تصویر در فضای ذخیره‌سازی یافت نشد." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": row.insuranceCardMime || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
