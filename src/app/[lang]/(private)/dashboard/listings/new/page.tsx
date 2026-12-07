import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { Alert, Card } from "@/components/ui";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.createListingTitle };
}

// Carers/vets land here right after verifying their email (?welcome=1). The listing form is built in M3.
export default async function NewListingPage({ searchParams }: PageProps<"/[lang]/dashboard/listings/new">) {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard/listings/new"));
  if (profile.role === "owner") redirect(href("/pets"));
  const welcome = (await searchParams).welcome === "1";

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-12">
      {welcome && <Alert kind="success">{t.dashboard.verified}</Alert>}
      <h1 className="text-3xl font-extrabold text-navy">{t.dashboard.createListingTitle}</h1>
      <Card>
        <p className="text-4xl" aria-hidden="true">🐾</p>
        <h2 className="mt-4 text-xl font-bold text-navy">{t.dashboard.listingSoonTitle}</h2>
        <p className="mt-2 text-muted">{t.dashboard.listingSoonText}</p>
        <Link href={href("/account")} className="mt-6 inline-block rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">
          {t.dashboard.goAccount}
        </Link>
      </Card>
    </div>
  );
}
