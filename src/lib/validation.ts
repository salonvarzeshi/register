import { z } from "zod";

const registrationStatuses = ["pending", "approved", "rejected"] as const;

export const MAX_INSURANCE_CARD_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9).
 */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[\u06F0-\u06F9]/g, (ch) =>
      String(ch.charCodeAt(0) - 0x06f0),
    )
    .replace(/[\u0660-\u0669]/g, (ch) =>
      String(ch.charCodeAt(0) - 0x0660),
    );
}

/**
 * Validates an Iranian 10-digit National ID (کد ملی) using the official mod-11 checksum.
 */
export function isValidIranianNationalId(raw: string): boolean {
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

/**
 * Normalizes Iranian mobile phone numbers (+989..., 00989..., 989..., 09...) to 09xxxxxxxxx.
 * Returns null if invalid.
 */
export function normalizeIranianPhone(raw: string): string | null {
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

export const registrationFieldsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.")
    .max(120, "نام و نام خانوادگی نباید بیش از ۱۲۰ کاراکتر باشد."),
  nationalId: z
    .string()
    .transform((v) => toAsciiDigits(v).trim())
    .refine(isValidIranianNationalId, "کد ملی واردشده معتبر نیست."),
  phone: z
    .string()
    .transform((v) => normalizeIranianPhone(v) ?? "")
    .refine(
      (v) => /^09\d{9}$/.test(v),
      "شماره تماس باید یک شماره موبایل معتبر ایرانی (مثل 09123456789) باشد.",
    ),
  teamName: z
    .string()
    .trim()
    .min(2, "نام تیم باید حداقل ۲ کاراکتر باشد.")
    .max(120, "نام تیم نباید بیش از ۱۲۰ کاراکتر باشد."),
  hasSportsInsurance: z.boolean(),
});

export const adminStatusUpdateSchema = z.object({
  status: z.enum(registrationStatuses, {
    message: "وضعیت انتخاب‌شده معتبر نیست.",
  }),
});

export const uuidSchema = z.string().uuid("شناسه معتبر نیست.");

export type ValidatedImageType = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

/**
 * Inspects file magic bytes to allow only genuine JPEG, PNG, or WebP images.
 * Blocks SVG, HTML, scripts, and disguised files regardless of filename or Content-Type.
 */
export function validateImageMagicBytes(
  buffer: Uint8Array,
): ValidatedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}
