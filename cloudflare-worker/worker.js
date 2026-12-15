import crypto from "node:crypto";

const TOKEN_TTL_SECONDS = 12 * 60 * 60;
const MAX_REGISTRATION_BODY_BYTES = 16 * 1024;
const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH", "DELETE", "OPTIONS"]);
const VALID_STATUSES = new Set(["pending", "approved", "rejected"]);
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_LABELS = {
  pending: "در انتظار بررسی",
  approved: "تایید شده",
  rejected: "رد شده",
};

function toAsciiDigits(input) {
  return input
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function isValidIranianNationalId(raw) {
  const code = toAsciiDigits(raw).trim();
  if (!/^\d{10}$/.test(code)) return false;
  if (/^(\d)\1{9}$/.test(code)) return false;

  const digits = code.split("").map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += digits[i] * (10 - i);
  }
  const remainder = sum % 11;
  const checkDigit = digits[9];

  if (remainder < 2) {
    return checkDigit === remainder;
  }
  return checkDigit === 11 - remainder;
}

function normalizeIranianPhone(raw) {
  const cleaned = toAsciiDigits(raw)
    .replace(/[\s\-().]/g, "")
    .trim();

  let normalized = cleaned;
  if (normalized.startsWith("+98")) {
    normalized = "0" + normalized.slice(3);
  } else if (normalized.startsWith("0098")) {
    normalized = "0" + normalized.slice(4);
  } else if (normalized.startsWith("98") && normalized.length === 12) {
    normalized = "0" + normalized.slice(2);
  } else if (/^9\d{9}$/.test(normalized)) {
    normalized = "0" + normalized;
  }

  return /^09\d{9}$/.test(normalized) ? normalized : null;
}

function validateRegistrationInput(body) {
  const fieldErrors = {};

  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() : "";
  if (fullName.length < 3) {
    fieldErrors.fullName = [
      "نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.",
    ];
  } else if (fullName.length > 120) {
    fieldErrors.fullName = [
      "نام و نام خانوادگی نباید بیش از ۱۲۰ کاراکتر باشد.",
    ];
  }

  const rawNationalId =
    typeof body.nationalId === "string"
      ? toAsciiDigits(body.nationalId).trim()
      : "";
  if (!isValidIranianNationalId(rawNationalId)) {
    fieldErrors.nationalId = ["کد ملی واردشده معتبر نیست."];
  }

  const rawPhone = typeof body.phone === "string" ? body.phone : "";
  const phone = normalizeIranianPhone(rawPhone);
  if (!phone) {
    fieldErrors.phone = [
      "شماره تماس باید یک شماره موبایل معتبر ایرانی (مثل 09123456789) باشد.",
    ];
  }

  const teamName =
    typeof body.teamName === "string" ? body.teamName.trim() : "";
  if (teamName.length < 2) {
    fieldErrors.teamName = ["نام تیم باید حداقل ۲ کاراکتر باشد."];
  } else if (teamName.length > 120) {
    fieldErrors.teamName = ["نام تیم نباید بیش از ۱۲۰ کاراکتر باشد."];
  }

  if (typeof body.hasSportsInsurance !== "boolean") {
    fieldErrors.hasSportsInsurance = [
      "لطفاً وضعیت بیمه ورزشی را انتخاب کنید.",
    ];
  }

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return {
      ok: false,
      error: fieldErrors[keys[0]][0],
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      nationalId: rawNationalId,
      phone,
      teamName,
      hasSportsInsurance: body.hasSportsInsurance,
    },
  };
}

function timingSafeEqualString(a, b) {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPassword(provided, storedHash) {
  if (!storedHash) {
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

function signAdminToken(username, secret) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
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

function verifyAdminToken(token, secret) {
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
    );
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== "string" ||
      parsed.role !== "admin" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "https://salonvarzeshi.github.io")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  const headers = new Headers();
  if (origin && allowed.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, DELETE, OPTIONS",
    );
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    headers.set("Access-Control-Max-Age", "86400");
  }
  headers.set("Vary", "Origin");
  return headers;
}

function applySecurityHeaders(headers, pathname) {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  if (pathname.startsWith("/api/admin")) {
    headers.set("Cache-Control", "private, no-store");
  }
}

function jsonResponse(request, env, pathname, data, status = 200) {
  const headers = getCorsHeaders(request, env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  applySecurityHeaders(headers, pathname);
  return new Response(JSON.stringify(data), { status, headers });
}

function getAdminConfig(env) {
  const username = (env.ADMIN_USERNAME || "").trim();
  const passwordHash = (env.ADMIN_PASSWORD_HASH || "").trim();
  const sessionSecret = (env.ADMIN_SESSION_SECRET || "").trim();
  if (!username || !sessionSecret) {
    throw new Error("ADMIN_USERNAME and ADMIN_SESSION_SECRET are required");
  }
  return {
    username,
    passwordHash,
    sessionSecret,
    passwordProtected: passwordHash.length > 0,
  };
}

function requireAdminAuth(request, env, pathname) {
  const cfg = getAdminConfig(env);
  const authHeader = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return {
      ok: false,
      response: jsonResponse(
        request,
        env,
        pathname,
        { error: "احراز هویت الزامی است." },
        401,
      ),
    };
  }

  const payload = verifyAdminToken(match[1].trim(), cfg.sessionSecret);
  if (!payload) {
    return {
      ok: false,
      response: jsonResponse(
        request,
        env,
        pathname,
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

function escapeLike(term) {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function escapeCsvCell(value) {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function mapRegistrationRow(r) {
  return {
    id: r.id,
    fullName: r.full_name,
    nationalId: r.national_id,
    phone: r.phone,
    teamName: r.team_name,
    hasSportsInsurance: Boolean(r.has_sports_insurance),
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function buildAdminWhere(url) {
  const rawQuery = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const insuranceFilter = url.searchParams.get("insurance") ?? "all";
  const statusFilter = url.searchParams.get("status") ?? "all";

  const clauses = [];
  const params = [];

  if (rawQuery) {
    const escapedText = `%${escapeLike(rawQuery)}%`;
    const asciiDigits = toAsciiDigits(rawQuery);
    const escapedDigits = `%${escapeLike(asciiDigits)}%`;
    clauses.push(
      `(full_name LIKE ? ESCAPE '\\' OR team_name LIKE ? ESCAPE '\\' OR national_id LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')`,
    );
    params.push(escapedText, escapedText, escapedDigits, escapedDigits);
  }

  if (insuranceFilter === "yes") {
    clauses.push("has_sports_insurance = 1");
  } else if (insuranceFilter === "no") {
    clauses.push("has_sports_insurance = 0");
  }

  if (VALID_STATUSES.has(statusFilter)) {
    clauses.push("status = ?");
    params.push(statusFilter);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  return { whereSql, params };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (!ALLOWED_METHODS.has(request.method)) {
      const headers = getCorsHeaders(request, env);
      applySecurityHeaders(headers, pathname);
      return new Response("Method Not Allowed", { status: 405, headers });
    }

    if (request.method === "OPTIONS") {
      const headers = getCorsHeaders(request, env);
      applySecurityHeaders(headers, pathname);
      return new Response(null, { status: 204, headers });
    }

    if (pathname !== "/health" && !pathname.startsWith("/api/")) {
      return jsonResponse(request, env, pathname, { error: "Not Found" }, 404);
    }

    try {
      // GET /health
      if (request.method === "GET" && pathname === "/health") {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return jsonResponse(request, env, pathname, { ok: true, db: "d1" });
      }

      // POST /api/registrations
      if (request.method === "POST" && pathname === "/api/registrations") {
        const contentLengthHeader = request.headers.get("Content-Length");
        if (
          contentLengthHeader &&
          Number(contentLengthHeader) > MAX_REGISTRATION_BODY_BYTES
        ) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "حجم درخواست بیش از حد مجاز است." },
            413,
          );
        }

        let rawText;
        try {
          rawText = await request.text();
        } catch {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "بدنه درخواست نامعتبر است." },
            400,
          );
        }

        if (
          new TextEncoder().encode(rawText).byteLength >
          MAX_REGISTRATION_BODY_BYTES
        ) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "حجم درخواست بیش از حد مجاز است." },
            413,
          );
        }

        let body;
        try {
          const parsedJson = JSON.parse(rawText);
          if (
            !parsedJson ||
            typeof parsedJson !== "object" ||
            Array.isArray(parsedJson)
          ) {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "ساختار JSON درخواست نامعتبر است." },
              400,
            );
          }
          body = parsedJson;
        } catch {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "ساختار JSON درخواست نامعتبر است." },
            400,
          );
        }

        if (typeof body.website === "string" && body.website.trim() !== "") {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "درخواست نامعتبر است." },
            400,
          );
        }

        const validation = validateRegistrationInput(body);
        if (!validation.ok) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: validation.error, fieldErrors: validation.fieldErrors },
            400,
          );
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM registrations WHERE national_id = ? LIMIT 1",
        )
          .bind(validation.data.nationalId)
          .first();

        if (existing) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "این کد ملی قبلاً در سامانه ثبت شده است." },
            409,
          );
        }

        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        try {
          await env.DB.prepare(
            `INSERT INTO registrations (id, full_name, national_id, phone, team_name, has_sports_insurance, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
          )
            .bind(
              id,
              validation.data.fullName,
              validation.data.nationalId,
              validation.data.phone,
              validation.data.teamName,
              validation.data.hasSportsInsurance ? 1 : 0,
              now,
              now,
            )
            .run();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("UNIQUE") || msg.includes("constraint")) {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "این کد ملی قبلاً در سامانه ثبت شده است." },
              409,
            );
          }
          throw err;
        }

        return jsonResponse(
          request,
          env,
          pathname,
          {
            ok: true,
            id,
            createdAt: now,
            message: "ثبت‌نام شما با موفقیت انجام شد.",
          },
          201,
        );
      }

      // POST /api/admin/login
      if (request.method === "POST" && pathname === "/api/admin/login") {
        let body;
        try {
          const parsedJson = await request.json();
          if (
            !parsedJson ||
            typeof parsedJson !== "object" ||
            Array.isArray(parsedJson)
          ) {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "اطلاعات ورود نامعتبر است." },
              400,
            );
          }
          body = parsedJson;
        } catch {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "اطلاعات ورود نامعتبر است." },
            400,
          );
        }

        const username =
          typeof body.username === "string" ? body.username.trim() : "";
        const password = typeof body.password === "string" ? body.password : "";

        const cfg = getAdminConfig(env);
        const userOk = timingSafeEqualString(username, cfg.username);
        const passOk = verifyPassword(password, cfg.passwordHash);

        if (!userOk || !passOk) {
          await new Promise((resolve) => setTimeout(resolve, 300));
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "نام کاربری یا رمز عبور اشتباه است." },
            401,
          );
        }

        const token = signAdminToken(cfg.username, cfg.sessionSecret);
        return jsonResponse(request, env, pathname, {
          token,
          user: { username: cfg.username },
          passwordProtected: cfg.passwordProtected,
        });
      }

      // GET /api/admin/me
      if (request.method === "GET" && pathname === "/api/admin/me") {
        const auth = requireAdminAuth(request, env, pathname);
        if (!auth.ok) return auth.response;

        return jsonResponse(request, env, pathname, {
          user: { username: auth.username },
          passwordProtected: auth.passwordProtected,
        });
      }

      // GET /api/admin/registrations
      if (request.method === "GET" && pathname === "/api/admin/registrations") {
        const auth = requireAdminAuth(request, env, pathname);
        if (!auth.ok) return auth.response;

        const page = Math.max(
          1,
          Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
        );
        const limit = Math.min(
          50,
          Math.max(
            1,
            Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20,
          ),
        );
        const offset = (page - 1) * limit;
        const { whereSql, params } = buildAdminWhere(url);

        const itemsStmt = env.DB.prepare(
          `SELECT id, full_name, national_id, phone, team_name, has_sports_insurance, status, created_at, updated_at
           FROM registrations ${whereSql}
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`,
        ).bind(...params, limit, offset);

        const countStmt = env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM registrations ${whereSql}`,
        ).bind(...params);

        const statsStmt = env.DB.prepare(
          `SELECT
             COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN has_sports_insurance = 1 THEN 1 ELSE 0 END), 0) AS insured,
             COALESCE(SUM(CASE WHEN has_sports_insurance = 0 THEN 1 ELSE 0 END), 0) AS uninsured,
             COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
             COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved,
             COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected
           FROM registrations`,
        );

        const [itemsRes, countRes, statsRes] = await env.DB.batch([
          itemsStmt,
          countStmt,
          statsStmt,
        ]);

        const items = (itemsRes.results || []).map(mapRegistrationRow);
        const totalFiltered = Number(countRes.results?.[0]?.cnt ?? 0);
        const s = statsRes.results?.[0] || {};

        return jsonResponse(request, env, pathname, {
          items,
          pagination: {
            page,
            limit,
            total: totalFiltered,
            totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
          },
          stats: {
            total: Number(s.total ?? 0),
            insured: Number(s.insured ?? 0),
            uninsured: Number(s.uninsured ?? 0),
            pending: Number(s.pending ?? 0),
            approved: Number(s.approved ?? 0),
            rejected: Number(s.rejected ?? 0),
          },
        });
      }

      // GET /api/admin/registrations/export
      if (
        request.method === "GET" &&
        pathname === "/api/admin/registrations/export"
      ) {
        const auth = requireAdminAuth(request, env, pathname);
        if (!auth.ok) return auth.response;

        const { whereSql, params } = buildAdminWhere(url);
        const res = await env.DB.prepare(
          `SELECT id, full_name, national_id, phone, team_name, has_sports_insurance, status, created_at
           FROM registrations ${whereSql}
           ORDER BY created_at DESC
           LIMIT 5000`,
        )
          .bind(...params)
          .all();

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

        const rows = res.results || [];
        const lines = [
          header.map(escapeCsvCell).join(","),
          ...rows.map((r) =>
            [
              r.id,
              r.full_name,
              r.national_id,
              r.phone,
              r.team_name,
              r.has_sports_insurance ? "دارد" : "ندارد",
              STATUS_LABELS[r.status] ?? r.status,
              r.created_at,
            ]
              .map(escapeCsvCell)
              .join(","),
          ),
        ];

        const csvBody = "\uFEFF" + lines.join("\r\n");
        const headers = getCorsHeaders(request, env);
        headers.set("Content-Type", "text/csv; charset=utf-8");
        headers.set(
          "Content-Disposition",
          'attachment; filename="registrations.csv"',
        );
        applySecurityHeaders(headers, pathname);

        return new Response(csvBody, { status: 200, headers });
      }

      // PATCH / DELETE /api/admin/registrations/:id
      const idMatch = /^\/api\/admin\/registrations\/([^/]+)$/.exec(pathname);
      if (idMatch && (request.method === "PATCH" || request.method === "DELETE")) {
        const auth = requireAdminAuth(request, env, pathname);
        if (!auth.ok) return auth.response;

        const id = idMatch[1];
        if (!UUID_RE.test(id)) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "شناسه نامعتبر است." },
            400,
          );
        }

        if (request.method === "PATCH") {
          let body;
          try {
            body = await request.json();
          } catch {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "بدنه درخواست نامعتبر است." },
              400,
            );
          }

          const status =
            body && typeof body.status === "string" ? body.status : "";
          if (!VALID_STATUSES.has(status)) {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "وضعیت انتخاب‌شده معتبر نیست." },
              400,
            );
          }

          const now = new Date().toISOString();
          const updated = await env.DB.prepare(
            `UPDATE registrations
             SET status = ?, updated_at = ?
             WHERE id = ?
             RETURNING id, full_name, national_id, phone, team_name, has_sports_insurance, status, created_at, updated_at`,
          )
            .bind(status, now, id)
            .first();

          if (!updated) {
            return jsonResponse(
              request,
              env,
              pathname,
              { error: "ثبت‌نام مورد نظر یافت نشد." },
              404,
            );
          }

          return jsonResponse(request, env, pathname, {
            item: mapRegistrationRow(updated),
          });
        }

        const deleted = await env.DB.prepare(
          "DELETE FROM registrations WHERE id = ? RETURNING id",
        )
          .bind(id)
          .first();

        if (!deleted) {
          return jsonResponse(
            request,
            env,
            pathname,
            { error: "ثبت‌نام مورد نظر یافت نشد." },
            404,
          );
        }

        return jsonResponse(request, env, pathname, { ok: true });
      }

      return jsonResponse(request, env, pathname, { error: "Not Found" }, 404);
    } catch (err) {
      console.error(
        "Unhandled Worker error:",
        err instanceof Error ? err.message : String(err),
      );
      return jsonResponse(
        request,
        env,
        pathname,
        { error: "خطای داخلی سرور" },
        500,
      );
    }
  },
};
