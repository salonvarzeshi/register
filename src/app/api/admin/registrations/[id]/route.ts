import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { registrations } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { verifySameOrigin } from "@/lib/security";
import { deleteInsuranceCard } from "@/lib/storage";
import { adminStatusUpdateSchema, uuidSchema } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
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

  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "درخواست از مبدا نامعتبر ارسال شده است." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "شناسه نامعتبر است." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "بدنه درخواست نامعتبر است." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = adminStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "وضعیت انتخاب‌شده معتبر نیست." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [updated] = await db
    .update(registrations)
    .set({
      status: parsed.data.status,
      updatedAt: new Date(),
    })
    .where(eq(registrations.id, id))
    .returning({
      id: registrations.id,
      fullName: registrations.fullName,
      nationalId: registrations.nationalId,
      phone: registrations.phone,
      teamName: registrations.teamName,
      hasSportsInsurance: registrations.hasSportsInsurance,
      hasInsuranceCard: sql<boolean>`${registrations.insuranceCardKey} IS NOT NULL`,
      insuranceCardMime: registrations.insuranceCardMime,
      insuranceCardSize: registrations.insuranceCardSize,
      status: registrations.status,
      createdAt: registrations.createdAt,
      updatedAt: registrations.updatedAt,
    });

  if (!updated) {
    return NextResponse.json(
      { error: "ثبت‌نام مورد نظر یافت نشد." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ item: updated }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(request: Request, context: RouteContext) {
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

  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "درخواست از مبدا نامعتبر ارسال شده است." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "شناسه نامعتبر است." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [deleted] = await db
    .delete(registrations)
    .where(eq(registrations.id, id))
    .returning({
      id: registrations.id,
      insuranceCardKey: registrations.insuranceCardKey,
    });

  if (!deleted) {
    return NextResponse.json(
      { error: "ثبت‌نام مورد نظر یافت نشد." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  if (deleted.insuranceCardKey) {
    try {
      await deleteInsuranceCard(deleted.insuranceCardKey);
    } catch {
      console.error("Failed to remove insurance card from object storage");
    }
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
