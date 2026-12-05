// Languages the site supports. English is served without a prefix ("/about"),
// other languages get one ("/el/about", "/ru/about").
// To add Greek or Russian: create src/i18n/dictionaries/el.json (same keys as en.json),
// add it to `dictionaries` in ./dictionaries.ts, then add the code here.
export const locales = ["en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<string, string> = {
  en: "English",
  el: "Ελληνικά",
  ru: "Русский",
};

export function isLocale(value: string | undefined): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

/** Build a link for the given language: "/about" for English, "/el/about" for Greek. */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (locale === defaultLocale) return clean;
  return clean === "/" ? `/${locale}` : `/${locale}${clean}`;
}
