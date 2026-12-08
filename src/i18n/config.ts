// Languages the site supports. English is served without a prefix ("/about"),
// other languages get one ("/el/about", "/ru/about").
export const locales = ["en", "el", "ru"] as const;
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

/** Locale for dates and numbers (British-style dates for English). */
export function dateLocale(locale: string): string {
  return locale === "en" ? "en-GB" : locale;
}
