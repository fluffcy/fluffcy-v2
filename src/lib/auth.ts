import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { localePath, type Locale } from "@/i18n/config";

export type Role = "owner" | "carer" | "vet";

export type Profile = {
  id: string;
  email: string;
  role: Role;
  is_admin: boolean;
  full_name: string;
  phone: string | null;
  locale: Locale;
  suspended_at: string | null;
};

/** The logged-in user's profile, or null. Reads cookies — use inside <Suspense> or a dynamic route. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  await io(); // session checks read the clock — always run at request time, never prerender
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, role, is_admin, full_name, phone, locale, suspended_at")
    .eq("id", userId)
    .single();
  if (!data) return null;
  return { ...data, email: String(claims.claims.email ?? "") } as Profile;
});

/** Like getCurrentProfile, but sends visitors who aren't logged in to the login page. */
export async function requireProfile(locale: Locale, next: string): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`${localePath(locale, "/login")}?next=${encodeURIComponent(next)}`);
  return profile;
}

/** Sign-up page that brings the visitor back to `next` (e.g. the sitter they wanted to book). */
export function signupPath(locale: Locale, next: string): string {
  return `${localePath(locale, "/signup")}?next=${encodeURIComponent(next)}`;
}

/** Where to send someone right after they log in / verify their email. */
export function homeFor(role: Role, locale: Locale, firstTime = false): string {
  if (role === "owner") return localePath(locale, firstTime ? "/pets?welcome=1" : "/pets");
  return localePath(locale, firstTime ? "/dashboard/listings/new?welcome=1" : "/dashboard");
}

/** Only allow same-site relative redirects (prevents ?next=https://evil.com). */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string") return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.length > 300) return null;
  // Browsers drop tabs/newlines and read "\" as "/", so "/<tab>/evil.com" would leave the site.
  if (/[\u0000-\u001f\\]/.test(next)) return null;
  return next;
}
