import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vazirmatn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "سامانه ثبت‌نام ورزشکاران | سالن ورزشی",
  description: "فرم اختصاصی ثبت نام آنلاین ورزشکاران و تیم‌ها",
  openGraph: {
    title: "سامانه ثبت‌نام ورزشکاران | سالن ورزشی",
    description: "فرم اختصاصی ثبت نام آنلاین ورزشکاران و تیم‌ها",
  },
  twitter: {
    card: "summary",
    title: "سامانه ثبت‌نام ورزشکاران | سالن ورزشی",
    description: "فرم اختصاصی ثبت نام آنلاین ورزشکاران و تیم‌ها",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
