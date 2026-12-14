import { NextResponse } from "next/server";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { registrations, registrationStatuses } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { escapeCsvCell } from "@/lib/security";
import { toAsciiDigits } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "تایید شده",
  rejected: "رد شده",
};

export async function GET(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const insuranceFilter = searchParams.get("insurance") ?? "all";
  const statusFilter = searchParams.get("status") ?? "all";

  const conditions: SQL[] = [];

  if (rawQuery) {
    const escapedText = `%${escapeLike(rawQuery)}%`;
    const asciiDigits = toAsciiDigits(rawQuery);
    const escapedDigits = `%${escapeLike(asciiDigits)}%`;
    const searchCond = or(
      ilike(registrations.fullName, escapedText),
      ilike(registrations.teamName, escapedText),
      ilike(registrations.nationalId, escapedDigits),
      ilike(registrations.phone, escapedDigits),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (insuranceFilter === "yes") {
    conditions.push(eq(registrations.hasSportsInsurance, true));
  } else if (insuranceFilter === "no") {
    conditions.push(eq(registrations.hasSportsInsurance, false));
  }

  if (
    registrationStatuses.includes(
      statusFilter as (typeof registrationStatuses)[number],
    )
  ) {
    conditions.push(eq(registrations.status, statusFilter));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: registrations.id,
      fullName: registrations.fullName,
      nationalId: registrations.nationalId,
      phone: registrations.phone,
      teamName: registrations.teamName,
      hasSportsInsurance: registrations.hasSportsInsurance,
      insuranceCardKey: registrations.insuranceCardKey,
      status: registrations.status,
      createdAt: registrations.createdAt,
    })
    .from(registrations)
    .where(whereClause)
    .orderBy(desc(registrations.createdAt))
    .limit(5000);

  const header = [
    "شناسه",
    "نام و نام خانوادگی",
    "کد ملی",
    "شماره تماس",
    "نام تیم",
    "بیمه ورزشی",
    "کارت بیمه",
    "وضعیت",
    "تاریخ ثبت",
  ];

  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.id,
        r.fullName,
        r.nationalId,
        r.phone,
        r.teamName,
        r.hasSportsInsurance ? "دارد" : "ندارد",
        r.insuranceCardKey ? "دارد" : "ندارد",
        STATUS_LABELS[r.status] ?? r.status,
        r.createdAt.toISOString(),
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];

  const csvBody = "\uFEFF" + lines.join("\r\n");

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="registrations.csv"',
      "X-Content-Type-Options": "nosniff",
      ...NO_STORE_HEADERS,
    },
  });
}
