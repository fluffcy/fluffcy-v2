import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { SERVICE_TYPES } from "@/lib/services";
import { Alert, Card } from "@/components/ui";
import { NewListingForm } from "@/components/listings/EditorForms";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.createListingTitle };
}

// Carers/vets land here right after verifying their email (?welcome=1).
export default async function NewListingPage({ searchParams }: PageProps<"/[lang]/dashboard/listings/new">) {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard/listings/new"));
  if (profile.role === "owner") redirect(href("/pets"));
  const welcome = (await searchParams).welcome === "1";

  // Vets only see vet services; carers never see them.
  const services = SERVICE_TYPES.filter((s) => s.audience === profile.role).map((s) => s.code);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-12">
      {welcome && <Alert kind="success">{t.dashboard.verified}</Alert>}
      <h1 className="text-3xl font-extrabold text-navy">{t.dashboard.createListingTitle}</h1>
      <Card>
        <NewListingForm t={t.listingForm} services={services} serviceNames={t.services} locale={locale} />
      </Card>
    </div>
  );
}
