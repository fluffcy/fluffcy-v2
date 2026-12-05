import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, localePath, type Locale } from "./config";
import type en from "./dictionaries/en.json";

export type Dictionary = typeof en;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import("./dictionaries/en.json").then((m) => m.default),
};

/** Current language, its translations, and a link helper. Server Components only. */
export async function getI18n() {
  const locale = await lang();
  if (!isLocale(locale)) notFound();
  const t = await dictionaries[locale]();
  return {
    locale,
    t,
    href: (path: string) => localePath(locale, path),
  };
}
