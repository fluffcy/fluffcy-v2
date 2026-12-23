"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";

// Small and self-contained on purpose: it must work even when something else on the page is broken.
const TEXT: Record<Locale, { title: string; text: string; retry: string; home: string }> = {
  en: { title: "Something went wrong", text: "This page didn't load properly. Please try again.", retry: "Try again", home: "Back to home" },
  el: { title: "Κάτι πήγε στραβά", text: "Η σελίδα δεν φορτώθηκε σωστά. Δοκιμάστε ξανά.", retry: "Δοκιμάστε ξανά", home: "Πίσω στην αρχική" },
  ru: { title: "Что-то пошло не так", text: "Страница не загрузилась. Попробуйте ещё раз.", retry: "Попробовать снова", home: "На главную" },
};

export default function ErrorPage({ error }: { error: unknown }) {
  const first = usePathname()?.split("/")[1];
  const locale = isLocale(first) ? first : defaultLocale;
  const t = TEXT[locale];
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-6xl" aria-hidden="true">🐾</p>
      <h1 className="mt-6 text-3xl font-extrabold text-navy">{t.title}</h1>
      <p className="mt-2 text-muted">{t.text}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">{t.retry}</button>
        {/* Full page load: clears whatever broke. */}
        <button type="button" onClick={() => window.location.assign(localePath(locale, "/"))} className="rounded-full px-6 py-3 font-bold text-navy ring-1 ring-navy/20 hover:bg-cream-200">{t.home}</button>
      </div>
    </div>
  );
}
