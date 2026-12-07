import "server-only";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import type { Locale } from "@/i18n/config";

/** Admin pages: must be logged in AND an admin. Everyone else gets a plain 404. */
export async function requireAdmin(locale: Locale, next: string) {
  const profile = await requireProfile(locale, next);
  if (!profile.is_admin) notFound();
  return profile;
}
