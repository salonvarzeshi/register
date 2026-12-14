import { sql } from "drizzle-orm";
import { db } from "@/db";
import { auth } from "./server";

export type AdminUser = {
  id: string;
  email: string;
  name?: string | null;
  role?: string | null;
};

export type AdminCheckResult =
  | { ok: true; user: AdminUser }
  | { ok: false; status: 401 | 403 };

function hasAdminRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return role
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .includes("admin");
}

/**
 * Verifies that the incoming request has an authenticated Neon Auth session
 * belonging to a user with the `admin` role.
 */
export async function requireAdmin(): Promise<AdminCheckResult> {
  const { data: session } = await auth.getSession();
  const user = session?.user as AdminUser | undefined;

  if (!user?.id) {
    return { ok: false, status: 401 };
  }

  // Check role from session first; fall back to neon_auth.user in case session cache is stale
  if (hasAdminRole(user.role)) {
    return { ok: true, user };
  }

  try {
    const res = await db.execute<{ role: string | null }>(
      sql`SELECT role FROM neon_auth."user" WHERE id = ${user.id} LIMIT 1`,
    );
    const dbRole = res.rows[0]?.role;
    if (hasAdminRole(dbRole)) {
      return { ok: true, user: { ...user, role: dbRole } };
    }
  } catch {
    // Ignore DB lookup errors if neon_auth schema differs; fail closed as 403
  }

  return { ok: false, status: 403 };
}
