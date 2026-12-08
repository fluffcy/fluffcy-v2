import "server-only";
import { cacheLife } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import type { Locale } from "@/i18n/config";

/** Admin pages: must be logged in AND an admin. Everyone else gets a plain 404. */
export async function requireAdmin(locale: Locale, next: string) {
  const profile = await requireProfile(locale, next);
  if (!profile.is_admin) notFound();
  return profile;
}


/** Emails + verification state for all logins (server key; admin pages only). */
export async function authUsersById() {
  const db = createAdminClient();
  const map = new Map<string, { email: string; confirmed: boolean; lastSignIn: string | null }>();
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) map.set(u.id, { email: u.email ?? "", confirmed: !!u.email_confirmed_at, lastSignIn: u.last_sign_in_at ?? null });
    if (!data || data.users.length < 1000) break;
  }
  return map;
}

/** Is the Brevo key still accepted? Checked at most once an hour. */
export async function brevoHealthy(): Promise<boolean | null> {
  "use cache";
  cacheLife("hours");
  const key = process.env.BREVO_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1", { headers: { "api-key": key, accept: "application/json" } });
    return r.ok;
  } catch {
    return false;
  }
}

/** Link into the Stripe dashboard (test or live, matching the key in use). */
export function stripeDashboardUrl(path: string) {
  const test = (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
  return `https://dashboard.stripe.com/${test ? "test/" : ""}${path}`;
}
