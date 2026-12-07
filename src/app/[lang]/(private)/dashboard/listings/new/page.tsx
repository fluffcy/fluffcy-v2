import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { ComingSoon } from "@/components/ComingSoon";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.createListingTitle };
}

// Carers/vets land here right after verifying their email. The listing form is built in M3.
export default async function NewListingPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard/listings/new"));
  if (profile.role === "owner") redirect(href("/pets"));
  return <ComingSoon title={t.dashboard.createListingTitle} />;
}
