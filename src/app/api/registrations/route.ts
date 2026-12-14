import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { registrations } from "@/db/schema";
import {
  MAX_INSURANCE_CARD_BYTES,
  registrationFieldsSchema,
  validateImageMagicBytes,
} from "@/lib/validation";
import {
  deleteInsuranceCard,
  uploadInsuranceCard,
} from "@/lib/storage";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "درخواست از مبدا نامعتبر ارسال شده است." },
      { status: 403 },
    );
  }

  let rateLimit;
  try {
    rateLimit = await checkRateLimit(request, "register", 10, 15 * 60 * 1000);
  } catch {
    return NextResponse.json(
      { error: "خطا در بررسی محدودیت درخواست. لطفاً دوباره تلاش کنید." },
      { status: 500 },
    );
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "تعداد درخواست‌های شما بیش از حد مجاز بوده است. لطفاً چند دقیقه دیگر تلاش کنید.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "ساختار داده‌های ارسالی نامعتبر است." },
      { status: 400 },
    );
  }

  // Honeypot check to block automated bots
  const honeypot = formData.get("website");
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return NextResponse.json(
      { error: "درخواست نامعتبر است." },
      { status: 400 },
    );
  }

  const rawHasInsurance = String(formData.get("hasSportsInsurance") ?? "").trim().toLowerCase();
  if (rawHasInsurance !== "true" && rawHasInsurance !== "false") {
    return NextResponse.json(
      {
        error: "وضعیت بیمه ورزشی باید مشخص شود.",
        fieldErrors: { hasSportsInsurance: "لطفاً وضعیت بیمه ورزشی را انتخاب کنید." },
      },
      { status: 400 },
    );
  }

  const parsed = registrationFieldsSchema.safeParse({
    fullName: String(formData.get("fullName") ?? ""),
    nationalId: String(formData.get("nationalId") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    teamName: String(formData.get("teamName") ?? ""),
    hasSportsInsurance: rawHasInsurance === "true",
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const firstMessage =
      Object.values(flattened).flat()[0] || "اطلاعات واردشده معتبر نیست.";
    return NextResponse.json(
      { error: firstMessage, fieldErrors: flattened },
      { status: 400 },
    );
  }

  // Validate optional insurance card file
  const cardEntry = formData.get("insuranceCard");
  let cardBuffer: Buffer | null = null;
  let cardMime: string | null = null;
  let cardExt: string | null = null;
  let cardSize: number | null = null;

  if (cardEntry instanceof File && cardEntry.size > 0) {
    if (!parsed.data.hasSportsInsurance) {
      return NextResponse.json(
        {
          error:
            "برای آپلود تصویر کارت بیمه ورزشی باید گزینه «دارای بیمه ورزشی» را انتخاب کنید.",
        },
        { status: 400 },
      );
    }

    if (cardEntry.size > MAX_INSURANCE_CARD_BYTES) {
      return NextResponse.json(
        { error: "حجم عکس کارت بیمه نباید بیش از ۵ مگابایت باشد." },
        { status: 400 },
      );
    }

    const arrayBuffer = await cardEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detected = validateImageMagicBytes(buffer);
    if (!detected) {
      return NextResponse.json(
        {
          error:
            "فرمت فایل نامعتبر است. فقط تصاویر واقعی JPG، PNG یا WebP مجاز هستند.",
        },
        { status: 400 },
      );
    }

    cardBuffer = buffer;
    cardMime = detected.mime;
    cardExt = detected.ext;
    cardSize = buffer.length;
  }

  // Fast duplicate check before uploading file to object storage
  const existing = await db
    .select({ id: registrations.id })
    .from(registrations)
    .where(eq(registrations.nationalId, parsed.data.nationalId))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "این کد ملی قبلاً در سامانه ثبت شده است." },
      { status: 409 },
    );
  }

  let uploadedKey: string | null = null;
  try {
    if (cardBuffer && cardMime && cardExt) {
      uploadedKey = await uploadInsuranceCard(cardBuffer, cardMime, cardExt);
    }

    const [inserted] = await db
      .insert(registrations)
      .values({
        fullName: parsed.data.fullName,
        nationalId: parsed.data.nationalId,
        phone: parsed.data.phone,
        teamName: parsed.data.teamName,
        hasSportsInsurance: parsed.data.hasSportsInsurance,
        insuranceCardKey: uploadedKey,
        insuranceCardMime: cardMime,
        insuranceCardSize: cardSize,
        status: "pending",
      })
      .returning({
        id: registrations.id,
        createdAt: registrations.createdAt,
      });

    return NextResponse.json(
      {
        ok: true,
        id: inserted.id,
        createdAt: inserted.createdAt,
        message: "ثبت‌نام شما با موفقیت انجام شد.",
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    if (uploadedKey) {
      try {
        await deleteInsuranceCard(uploadedKey);
      } catch {
        // Ignore cleanup failure
      }
    }

    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr?.code === "23505" || pgErr?.cause?.code === "23505") {
      return NextResponse.json(
        { error: "این کد ملی قبلاً در سامانه ثبت شده است." },
        { status: 409 },
      );
    }

    console.error("Registration insert failed");
    return NextResponse.json(
      { error: "خطای سرور در ثبت اطلاعات. لطفاً بعداً دوباره تلاش کنید." },
      { status: 500 },
    );
  }
}
