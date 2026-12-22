"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { landingSource, SOURCE_COOKIE, SOURCE_MAX_AGE, type VisitSource } from "@/lib/source";

// Meta Pixel, loaded only after the visitor accepts cookies (EU rules).
// Without NEXT_PUBLIC_META_PIXEL_ID nothing loads and no banner is shown.

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const CONSENT_KEY = "fluffcy-consent";
const EVENT_COOKIE = "fl_ev"; // same name as in lib/tracking.ts
// Where this tab first landed from (kept in memory only; saved as a cookie only after consent).
let landing: VisitSource | null | undefined;
function keepSource() {
  if (document.cookie.split("; ").some((c) => c.startsWith(`${SOURCE_COOKIE}=`))) return;
  if (landing) document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify(landing))}; Max-Age=${SOURCE_MAX_AGE}; path=/; SameSite=Lax`;
}
const STANDARD = new Set(["PageView", "CompleteRegistration", "SubmitApplication", "Purchase", "Lead"]);

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: unknown;
  loaded: boolean;
  version: string;
};
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

function loadPixel(id: string) {
  if (window.fbq) return;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue.push(args);
  } as Fbq;
  n.queue = [];
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  window.fbq = n;
  window._fbq = n;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  n("init", id);
}

function send(name: string, params: Record<string, unknown> = {}, eventId?: string) {
  window.fbq?.(STANDARD.has(name) ? "track" : "trackCustom", name, params, eventId ? { eventID: eventId } : undefined);
}

function takeQueuedEvent(): { name: string; params?: Record<string, unknown> } | null {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${EVENT_COOKIE}=`));
  if (!raw) return null;
  document.cookie = `${EVENT_COOKIE}=; Max-Age=0; path=/`;
  try {
    return JSON.parse(decodeURIComponent(raw.slice(EVENT_COOKIE.length + 1)));
  } catch {
    return null;
  }
}

/** Cookie banner + pixel. Place it after the page content in the root layout. */
export function Tracking({ t, privacyHref }: { t: Dictionary["cookies"]; privacyHref: string }) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<"granted" | "denied" | null | undefined>(undefined);

  useEffect(() => {
    // Read the saved choice once, after hydration (localStorage isn't available on the server).
    if (landing === undefined) landing = landingSource(location.href, document.referrer);
    const saved = localStorage.getItem(CONSENT_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConsent(saved === "granted" || saved === "denied" ? saved : null);
  }, []);

  useEffect(() => {
    if (consent === undefined) return;
    const queued = takeQueuedEvent(); // always cleared, sent only with consent
    if (!PIXEL_ID || consent !== "granted") return;
    keepSource();
    loadPixel(PIXEL_ID);
    send("PageView");
    if (queued?.name) send(queued.name, queued.params);
  }, [pathname, consent]);

  if (!PIXEL_ID || consent !== null) return null;
  const choose = (c: "granted" | "denied") => {
    localStorage.setItem(CONSENT_KEY, c);
    setConsent(c);
  };
  return (
    <div role="dialog" aria-live="polite" aria-label={t.title} className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl bg-white p-4 shadow-xl ring-1 ring-cream-200 sm:p-5">
      <p className="text-sm text-ink">
        {t.text}{" "}
        <Link href={privacyHref} className="font-semibold text-navy underline">{t.privacy}</Link>
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => choose("denied")} className="rounded-full px-5 py-2 text-sm font-bold text-navy ring-1 ring-navy/20 hover:bg-cream">
          {t.decline}
        </button>
        <button type="button" onClick={() => choose("granted")} className="rounded-full bg-navy px-5 py-2 text-sm font-bold text-white hover:bg-navy-700">
          {t.accept}
        </button>
      </div>
    </div>
  );
}

/** Fires one pixel event when a page shows, at most once per id (e.g. Purchase on the paid booking page). */
export function TrackEvent({ name, params, id }: { name: string; params?: Record<string, unknown>; id: string }) {
  useEffect(() => {
    if (!PIXEL_ID) return;
    const key = `fl_sent_${name}_${id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    // Hand it to <Tracking>, which sends it once the visitor's consent is known.
    document.cookie = `${EVENT_COOKIE}=${encodeURIComponent(JSON.stringify({ name, params }))}; Max-Age=120; path=/; SameSite=Lax`;
  }, [name, params, id]);
  return null;
}

/** Footer link to change the cookie choice. */
export function CookieSettingsButton({ label }: { label: string }) {
  if (!PIXEL_ID) return null;
  return (
    <button
      type="button"
      onClick={() => {
        localStorage.removeItem(CONSENT_KEY);
        location.reload();
      }}
      className="hover:text-mint-600"
    >
      {label}
    </button>
  );
}
