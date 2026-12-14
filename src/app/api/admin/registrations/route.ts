import { NextResponse } from "next/server";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { registrations, registrationStatuses } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { toAsciiDigits } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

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
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20),
  );
  const offset = (page - 1) * limit;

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

  const [items, countRows, statsRows] = await Promise.all([
    db
      .select({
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
      })
      .from(registrations)
      .where(whereClause)
      .orderBy(desc(registrations.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(registrations)
      .where(whereClause),
    db
      .select({
        total: sql<number>`count(*)::int`,
        insured: sql<number>`count(*) filter (where ${registrations.hasSportsInsurance} = true)::int`,
        uninsured: sql<number>`count(*) filter (where ${registrations.hasSportsInsurance} = false)::int`,
        pending: sql<number>`count(*) filter (where ${registrations.status} = 'pending')::int`,
        approved: sql<number>`count(*) filter (where ${registrations.status} = 'approved')::int`,
        rejected: sql<number>`count(*) filter (where ${registrations.status} = 'rejected')::int`,
      })
      .from(registrations),
  ]);

  const totalFiltered = countRows[0]?.count ?? 0;

  return NextResponse.json(
    {
      items,
      pagination: {
        page,
        limit,
        total: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
      },
      stats: statsRows[0] ?? {
        total: 0,
        insured: 0,
        uninsured: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}
