import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, localePath, type Locale } from "./config";
import type en from "./dictionaries/en.json";

export type Dictionary = typeof en;

const english = () => import("./dictionaries/en.json").then((m) => m.default);

// Greek and Russian have no "admin" section: admin pages stay in English.
const withEnglishAdmin = (load: () => Promise<{ default: Omit<Dictionary, "admin"> }>) => async (): Promise<Dictionary> => {
  const [tr, en] = await Promise.all([load(), english()]);
  return { ...tr.default, admin: en.admin };
};

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: english,
  el: withEnglishAdmin(() => import("./dictionaries/el.json")),
  ru: withEnglishAdmin(() => import("./dictionaries/ru.json")),
};

/** Translations for a given language (for Server Actions / route handlers, which can't read the URL language). */
export function loadDictionary(locale: Locale): Promise<Dictionary> {
  return dictionaries[locale]();
}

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
