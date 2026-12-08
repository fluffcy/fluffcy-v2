"use client";

import { usePathname } from "next/navigation";
import { defaultLocale, isLocale, localeNames, localePath, locales, type Locale } from "@/i18n/config";

const SHORT: Record<Locale, string> = { en: "EN", el: "ΕΛ", ru: "RU" };

/** Small language picker: keeps you on the same page in the other language. */
export function LanguageSwitcher({ current }: { current: Locale }) {
  const pathname = usePathname() ?? "/";

  function go(next: string) {
    if (!isLocale(next) || next === current) return;
    const first = pathname.split("/")[1];
    const rest = isLocale(first) && first !== defaultLocale ? pathname.slice(first.length + 1) || "/" : pathname;
    window.location.assign(localePath(next, rest) + window.location.search);
  }

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Language / Γλώσσα / Язык</span>
      <select
        value={current}
        onChange={(e) => go(e.target.value)}
        className="cursor-pointer appearance-none rounded-full border border-navy/20 bg-transparent py-2 pl-3 pr-7 text-sm font-semibold text-navy hover:bg-cream-200"
      >
        {locales.map((l) => (
          <option key={l} value={l} aria-label={localeNames[l]}>
            {SHORT[l]}
          </option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-2.5 text-[10px] text-navy">▼</span>
    </label>
  );
}
