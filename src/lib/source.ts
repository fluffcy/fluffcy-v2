// First-touch attribution: where a visitor first came from (an ad, a post, Google…). It is saved in a
// first-party cookie only after the visitor accepts cookies (components/Tracking.tsx), and copied onto
// the account at sign-up (user metadata "source"). Link ads and posts with
// ?utm_source=…&utm_medium=…&utm_campaign=…&utm_content=…
export const SOURCE_COOKIE = "fl_src";
export const SOURCE_MAX_AGE = 90 * 86_400;

export type VisitSource = { s?: string; m?: string; c?: string; ct?: string; ref?: string; lp: string; at: string };

const clip = (v: string | null) => (v ? v.slice(0, 100) : undefined);

/** Where this page view came from, or null for a direct / internal visit. Browser only. */
export function landingSource(href: string, referrer: string): VisitSource | null {
  const url = new URL(href);
  const q = url.searchParams;
  let ref: string | undefined;
  try {
    const host = referrer ? new URL(referrer).hostname : "";
    if (host && host !== url.hostname && !host.endsWith("fluffcy.com")) ref = host;
  } catch {}
  const s = clip(q.get("utm_source")) ?? (q.has("fbclid") ? "facebook" : q.has("gclid") ? "google" : undefined);
  if (!s && !ref) return null;
  return {
    s, m: clip(q.get("utm_medium")), c: clip(q.get("utm_campaign")), ct: clip(q.get("utm_content")), ref,
    lp: url.pathname.slice(0, 100), at: new Date().toISOString().slice(0, 10),
  };
}

export function readSource(raw: string | undefined): VisitSource | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw));
    return v && typeof v === "object" && typeof v.lp === "string" ? (v as VisitSource) : null;
  } catch {
    return null;
  }
}
