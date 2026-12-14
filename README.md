# register

سامانه آنلاین ثبت‌نام ورزشکاران و تیم‌ها با پنل مدیریت امن، ساخته شده با **Next.js App Router** و **Neon** (Lakebase Postgres + Managed Better Auth + Object Storage خصوصی).

## امکانات و امنیت

- **فرم ثبت‌نام فارسی (RTL):** نام و نام خانوادگی، کد ملی (اعتبارسنجی الگوریتم رسمی رقم کنترل)، شماره تماس موبایل ایرانی، نام تیم، وضعیت بیمه ورزشی و آپلود اختیاری عکس کارت بیمه ورزشی.
- **ذخیره‌سازی امن فایل:** تصاویر کارت بیمه پس از بررسی Magic Bytes واقعی (فقط JPEG/PNG/WebP و حداکثر ۵ مگابایت) با نام UUID در باکت خصوصی Neon Object Storage (`insurance-cards`) ذخیره می‌شوند و فقط از طریق مسیر محافظت‌شده ادمین قابل مشاهده هستند.
- **مقابله با ربات و سوءاستفاده:** فیلد Honeypot، بررسی Same-Origin، و Rate Limiting ماندگار در Postgres (با IP هش‌شده با HMAC).
- **پنل ادمین محافظت‌شده (`/admin`):** احراز هویت با Neon Managed Better Auth و بررسی نقش `admin` در سرور، همراه با جستجو، فیلتر، تایید/رد/حذف، مشاهده امن تصویر کارت بیمه و خروجی CSV ایمن در برابر Formula Injection.
- **هدرهای امنیتی HTTP:** `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy`، `Permissions-Policy` و `Content-Security-Policy`.

## راه‌اندازی محلی

1. نصب وابستگی‌ها:
   ```bash
   npm install
   ```
2. کپی `.env.example` به `.env.local` (یا دریافت متغیرها با `neon env pull`) و تنظیم `NEON_AUTH_COOKIE_SECRET` (حداقل ۳۲ بایت تصادفی).
3. اجرای مایگریشن‌های دیتابیس:
   ```bash
   npm run db:migrate
   ```
4. ساخت اولین حساب ادمین به‌صورت تعاملی در ترمینال (ثبت‌نام عمومی پس از ساخت به‌طور خودکار بسته می‌شود):
   ```bash
   npm run admin:create
   ```
5. اجرای پروژه:
   ```bash
   npm run dev
   ```
