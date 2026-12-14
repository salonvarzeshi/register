# register

سامانه آنلاین ثبت‌نام ورزشکاران و تیم‌ها روی **GitHub Pages** با بک‌اند **Neon Functions** (Hono + Drizzle ORM + Lakebase Postgres).

- **فرم ثبت‌نام:** `https://salonvarzeshi.github.io/register/`
- **پنل ادمین:** `https://salonvarzeshi.github.io/register/admin`

## معماری و امنیت

- **فرانت‌اند استاتیک (`output: "export"` با `basePath: "/register"`):** از خروجی `out/` روی برنچ `gh-pages` در GitHub Pages منتشر می‌شود.
- **بک‌اند API روی Neon Functions (`backend/index.ts`):**
  - اعتبارسنجی کد ملی ایرانی (رقم کنترل mod-11) و نرمال‌سازی موبایل ایرانی (`09xxxxxxxxx`)، جلوگیری از کد ملی تکراری، و فیلد Honeypot ضد ربات.
  - بخش آپلود تصویر کارت بیمه در فرم فقط به‌صورت اختیاری در رابط کاربری وجود دارد و در سرور ذخیره نمی‌شود.
  - CORS محدود به دامنه `https://salonvarzeshi.github.io` (و `http://localhost:3000` برای توسعه محلی).
  - احراز هویت ادمین با توکن امضاشده HMAC-SHA256، مقایسه timing-safe و پشتیبانی از هش `scrypt:<saltHex>:<hashHex>` از طریق متغیر محیطی `ADMIN_PASSWORD_HASH` روی Neon Function.
  - خروجی CSV امن در برابر Formula Injection.

## به‌روزرسانی رمز یا نام کاربری ادمین در بک‌اند

نام کاربری و رمز عبور ادمین در `.env.local` (که در گیت ذخیره نمی‌شود) قرار گرفته و با دستور زیر به Neon Function منتقل می‌شود:

```bash
neon deploy --env .env.local
```
