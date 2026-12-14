import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * Verifies that browser mutating requests originate from the same host.
 */
export function verifySameOrigin(request: Request): boolean {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return true;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  return true;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function hashClientIp(ip: string): string {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET || "local-rate-limit-key";
  return crypto
    .createHmac("sha256", secret)
    .update(ip)
    .digest("hex")
    .slice(0, 32);
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Persistent Postgres-backed fixed-window rate limiter keyed by HMAC-hashed IP.
 */
export async function checkRateLimit(
  request: Request,
  bucket: string,
  maxRequests: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const ipHash = hashClientIp(getClientIp(request));
  const key = `${bucket}:${ipHash}`;
  const now = new Date();
  const windowSeconds = Math.ceil(windowMs / 1000);

  const [row] = await db
    .insert(rateLimits)
    .values({
      key,
      count: 1,
      windowStart: now,
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN EXTRACT(EPOCH FROM (NOW() - ${rateLimits.windowStart})) >= ${windowSeconds} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStart: sql`CASE WHEN EXTRACT(EPOCH FROM (NOW() - ${rateLimits.windowStart})) >= ${windowSeconds} THEN NOW() ELSE ${rateLimits.windowStart} END`,
      },
    })
    .returning({
      count: rateLimits.count,
      windowStart: rateLimits.windowStart,
    });

  const count = row?.count ?? 1;
  const elapsedMs = row ? now.getTime() - row.windowStart.getTime() : 0;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowMs - Math.max(0, elapsedMs)) / 1000),
  );

  return {
    allowed: count <= maxRequests,
    remaining: Math.max(0, maxRequests - count),
    retryAfterSeconds,
  };
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
