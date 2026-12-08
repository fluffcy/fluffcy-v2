import type { Metadata } from "next";
import { Manrope, Nunito } from "next/font/google";
import { lang } from "next/root-params";
import { localePath, locales } from "@/i18n/config";
import { getI18n } from "@/i18n/dictionaries";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Tracking } from "@/components/Tracking";
import "../globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "greek", "cyrillic"],
});

// Rounded, friendly headings. Nunito has no Greek letters: Greek headings fall back to Manrope.
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "cyrillic"],
  weight: ["700", "800", "900"],
});

export async function generateStaticParams() {
  return locales.map((l) => ({ lang: l }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: t.meta.title, template: "%s · Fluffcy" },
    description: t.meta.description,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { t, locale } = await getI18n();
  return (
    <html lang={await lang()} className={`${manrope.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <Tracking t={t.cookies} privacyHref={localePath(locale, "/privacy")} />
      </body>
    </html>
  );
}
