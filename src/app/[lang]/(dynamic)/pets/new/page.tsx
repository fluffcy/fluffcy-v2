import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile, safeNext } from "@/lib/auth";
import { Card } from "@/components/ui";
import { PetForm } from "@/components/forms/AccountForms";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pets.newTitle };
}

export default async function NewPetPage({ searchParams }: PageProps<"/[lang]/pets/new">) {
  const { t, locale, href } = await getI18n();
  await requireProfile(locale, href("/pets/new"));
  const next = safeNext((await searchParams).next) ?? undefined;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="mb-8 text-3xl font-extrabold text-navy">{t.pets.newTitle}</h1>
      <Card>
        <PetForm t={t.pets} errors={t.auth.errors} locale={locale} cancelHref={next ?? href("/pets")} next={next} />
      </Card>
    </div>
  );
}
