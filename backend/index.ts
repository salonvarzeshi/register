import crypto from "node:crypto";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import * as schema from "../src/db/schema";
import { registrations, registrationStatuses } from "../src/db/schema";
import {
  adminStatusUpdateSchema,
  registrationFieldsSchema,
  toAsciiDigits,
  uuidSchema,
} from "../src/lib/validation";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});
attachDatabasePool(pool);
const db = drizzle(pool, { schema });

const ORIGIN_SECRET = (process.env.ORIGIN_SECRET || "").trim();
if (!ORIGIN_SECRET) {
  throw new Error("ORIGIN_SECRET must be configured");
}

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS || "https://salonvarzeshi.github.io"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const TOKEN_TTL_SECONDS = 12 * 60 * 60;
const MAX_REGISTRATION_BODY_BYTES = 16 * 1024;

function getAdminConfig() {
  const username = (process.env.ADMIN_USERNAME || "").trim();
  const passwordHash = (process.env.ADMIN_PASSWORD_HASH || "").trim();
  const sessionSecret = (process.env.ADMIN_SESSION_SECRET || "").trim();

  if (!username || !sessionSecret) {
    throw new Error(
      "ADMIN_USERNAME and ADMIN_SESSION_SECRET must be configured",
    );
  }

  return {
    username,
    passwordHash,
    sessionSecret,
    passwordProtected: passwordHash.length > 0,
  };
}

function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPassword(provided: string, storedHash: string): boolean {
  if (!storedHash) {
    // Temporary bootstrap mode when no ADMIN_PASSWORD_HASH is set: allow empty password only
    return provided === "";
  }

  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;

  try {
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    if (salt.length === 0 || expected.length === 0) return false;
    const derived = crypto.scryptSync(provided, salt, expected.length);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

type TokenPayload = {
  sub: string;
  role: "admin";
  iat: number;
  exp: number;
};

function signAdminToken(username: string, secret: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: username,
    role: "admin",
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sigB64 = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sigB64}`;
}

function verifyAdminToken(token: string, secret: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  const sigBuf = Buffer.from(sigB64, "utf8");
  const expectedBuf = Buffer.from(expectedSigB64, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as Partial<TokenPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== "string" ||
      parsed.role !== "admin" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed as TokenPayload;
  } catch {
    return null;
  }
}

function requireAdminAuth(c: Context): {
  ok: true;
  username: string;
  passwordProtected: boolean;
} | { ok: false; response: Response } {
  const cfg = getAdminConfig();
  const authHeader = c.req.header("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return {
      ok: false,
      response: c.json({ error: "احراز هویت الزامی است." }, 401),
    };
  }

  const payload = verifyAdminToken(match[1].trim(), cfg.sessionSecret);
  if (!payload) {
    return {
      ok: false,
      response: c.json(
        { error: "نشست شما منقضی شده یا نامعتبر است. لطفاً مجدداً وارد شوید." },
        401,
      ),
    };
  }

  return {
    ok: true,
    username: payload.sub,
    passwordProtected: cfg.passwordProtected,
  };
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "تایید شده",
  rejected: "رد شده",
};

const app = new Hono();

// Reject direct requests to the Neon Function URL that bypass Cloudflare
app.use("*", async (c, next) => {
  const providedSecret = c.req.header("x-secret");
  if (!providedSecret || !timingSafeEqualString(providedSecret, ORIGIN_SECRET)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  await next();
});

app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return "";
      return ALLOWED_ORIGINS.includes(origin) ? origin : "";
    },
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  }),
);

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  if (c.req.path.startsWith("/api/admin")) {
    c.header("Cache-Control", "private, no-store");
  }
});

app.get("/health", (c) => c.json({ ok: true }));

app.post("/api/registrations", async (c) => {
  const contentLengthHeader = c.req.header("Content-Length");
  if (
    contentLengthHeader &&
    Number(contentLengthHeader) > MAX_REGISTRATION_BODY_BYTES
  ) {
    return c.json({ error: "حجم درخواست بیش از حد مجاز است." }, 413);
  }

  let rawText: string;
  try {
    rawText = await c.req.text();
  } catch {
    return c.json({ error: "بدنه درخواست نامعتبر است." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_REGISTRATION_BODY_BYTES) {
    return c.json({ error: "حجم درخواست بیش از حد مجاز است." }, 413);
  }

  let body: Record<string, unknown>;
  try {
    const parsedJson: unknown = JSON.parse(rawText);
    if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
      return c.json({ error: "ساختار JSON درخواست نامعتبر است." }, 400);
    }
    body = parsedJson as Record<string, unknown>;
  } catch {
    return c.json({ error: "ساختار JSON درخواست نامعتبر است." }, 400);
  }

  // Honeypot anti-bot field
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return c.json({ error: "درخواست نامعتبر است." }, 400);
  }

  if (typeof body.hasSportsInsurance !== "boolean") {
    return c.json(
      {
        error: "وضعیت بیمه ورزشی باید مشخص شود.",
        fieldErrors: {
          hasSportsInsurance: "لطفاً وضعیت بیمه ورزشی را انتخاب کنید.",
        },
      },
      400,
    );
  }

  const parsed = registrationFieldsSchema.safeParse({
    fullName: typeof body.fullName === "string" ? body.fullName : "",
    nationalId: typeof body.nationalId === "string" ? body.nationalId : "",
    phone: typeof body.phone === "string" ? body.phone : "",
    teamName: typeof body.teamName === "string" ? body.teamName : "",
    hasSportsInsurance: body.hasSportsInsurance,
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const firstMessage =
      Object.values(flattened).flat()[0] || "اطلاعات واردشده معتبر نیست.";
    return c.json({ error: firstMessage, fieldErrors: flattened }, 400);
  }

  try {
    const existing = await db
      .select({ id: registrations.id })
      .from(registrations)
      .where(eq(registrations.nationalId, parsed.data.nationalId))
      .limit(1);

    if (existing.length > 0) {
      return c.json({ error: "این کد ملی قبلاً در سامانه ثبت شده است." }, 409);
    }

    const [inserted] = await db
      .insert(registrations)
      .values({
        fullName: parsed.data.fullName,
        nationalId: parsed.data.nationalId,
        phone: parsed.data.phone,
        teamName: parsed.data.teamName,
        hasSportsInsurance: parsed.data.hasSportsInsurance,
        insuranceCardKey: null,
        insuranceCardMime: null,
        insuranceCardSize: null,
        status: "pending",
      })
      .returning({
        id: registrations.id,
        createdAt: registrations.createdAt,
      });

    return c.json(
      {
        ok: true,
        id: inserted.id,
        createdAt: inserted.createdAt,
        message: "ثبت‌نام شما با موفقیت انجام شد.",
      },
      201,
    );
  } catch (err: unknown) {
    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr?.code === "23505" || pgErr?.cause?.code === "23505") {
      return c.json({ error: "این کد ملی قبلاً در سامانه ثبت شده است." }, 409);
    }
    console.error("Registration insert failed");
    return c.json(
      { error: "خطای سرور در ثبت اطلاعات. لطفاً بعداً دوباره تلاش کنید." },
      500,
    );
  }
});

app.post("/api/admin/login", async (c) => {
  let body: Record<string, unknown>;
  try {
    const parsedJson: unknown = await c.req.json();
    if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
      return c.json({ error: "اطلاعات ورود نامعتبر است." }, 400);
    }
    body = parsedJson as Record<string, unknown>;
  } catch {
    return c.json({ error: "اطلاعات ورود نامعتبر است." }, 400);
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const cfg = getAdminConfig();
  const userOk = timingSafeEqualString(username, cfg.username);
  const passOk = verifyPassword(password, cfg.passwordHash);

  if (!userOk || !passOk) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return c.json({ error: "نام کاربری یا رمز عبور اشتباه است." }, 401);
  }

  const token = signAdminToken(cfg.username, cfg.sessionSecret);
  return c.json({
    token,
    user: { username: cfg.username },
    passwordProtected: cfg.passwordProtected,
  });
});

app.get("/api/admin/me", (c) => {
  const auth = requireAdminAuth(c);
  if (!auth.ok) return auth.response;

  return c.json({
    user: { username: auth.username },
    passwordProtected: auth.passwordProtected,
  });
});

function buildAdminFilters(c: Context) {
  const rawQuery = (c.req.query("q") ?? "").trim().slice(0, 100);
  const insuranceFilter = c.req.query("insurance") ?? "all";
  const statusFilter = c.req.query("status") ?? "all";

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

  return conditions.length > 0 ? and(...conditions) : undefined;
}

app.get("/api/admin/registrations", async (c) => {
  const auth = requireAdminAuth(c);
  if (!auth.ok) return auth.response;

  const page = Math.max(
    1,
    Number.parseInt(c.req.query("page") ?? "1", 10) || 1,
  );
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(c.req.query("limit") ?? "20", 10) || 20),
  );
  const offset = (page - 1) * limit;
  const whereClause = buildAdminFilters(c);

  const [items, countRows, statsRows] = await Promise.all([
    db
      .select({
        id: registrations.id,
        fullName: registrations.fullName,
        nationalId: registrations.nationalId,
        phone: registrations.phone,
        teamName: registrations.teamName,
        hasSportsInsurance: registrations.hasSportsInsurance,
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

  return c.json({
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
  });
});

app.get("/api/admin/registrations/export", async (c) => {
  const auth = requireAdminAuth(c);
  if (!auth.ok) return auth.response;

  const whereClause = buildAdminFilters(c);

  const rows = await db
    .select({
      id: registrations.id,
      fullName: registrations.fullName,
      nationalId: registrations.nationalId,
      phone: registrations.phone,
      teamName: registrations.teamName,
      hasSportsInsurance: registrations.hasSportsInsurance,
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
        STATUS_LABELS[r.status] ?? r.status,
        r.createdAt.toISOString(),
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];

  const csvBody = "\uFEFF" + lines.join("\r\n");

  return new Response(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="registrations.csv"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});

app.patch("/api/admin/registrations/:id", async (c) => {
  const auth = requireAdminAuth(c);
  if (!auth.ok) return auth.response;

  const id = c.req.param("id");
  if (!uuidSchema.safeParse(id).success) {
    return c.json({ error: "شناسه نامعتبر است." }, 400);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "بدنه درخواست نامعتبر است." }, 400);
  }

  const parsed = adminStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "وضعیت انتخاب‌شده معتبر نیست." }, 400);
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
      status: registrations.status,
      createdAt: registrations.createdAt,
      updatedAt: registrations.updatedAt,
    });

  if (!updated) {
    return c.json({ error: "ثبت‌نام مورد نظر یافت نشد." }, 404);
  }

  return c.json({ item: updated });
});

app.delete("/api/admin/registrations/:id", async (c) => {
  const auth = requireAdminAuth(c);
  if (!auth.ok) return auth.response;

  const id = c.req.param("id");
  if (!uuidSchema.safeParse(id).success) {
    return c.json({ error: "شناسه نامعتبر است." }, 400);
  }

  const [deleted] = await db
    .delete(registrations)
    .where(eq(registrations.id, id))
    .returning({ id: registrations.id });

  if (!deleted) {
    return c.json({ error: "ثبت‌نام مورد نظر یافت نشد." }, 404);
  }

  return c.json({ ok: true });
});

app.onError((err, c) => {
  console.error("Unhandled backend error:", err.message);
  return c.json({ error: "خطای داخلی سرور" }, 500);
});

export default app;
