import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { PetForm } from "@/components/forms/AccountForms";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pets.editTitle };
}

export default async function EditPetPage({ params }: PageProps<"/[lang]/pets/[id]">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  await requireProfile(locale, href(`/pets/${id}`));

  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: pet } = await supabase
    .from("pets")
    .select("id, name, species, breed, birth_year, size, notes")
    .eq("id", id)
    .maybeSingle();
  if (!pet) notFound(); // also covers other people's pets (hidden by RLS)

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="mb-8 text-3xl font-extrabold text-navy">{t.pets.editTitle}</h1>
      <Card>
        <PetForm
          t={t.pets}
          errors={t.auth.errors}
          locale={locale}
          cancelHref={href("/pets")}
          pet={{
            id: pet.id,
            name: pet.name,
            species: pet.species,
            breed: pet.breed ?? "",
            birth_year: pet.birth_year ? String(pet.birth_year) : "",
            size: pet.size ?? "",
            notes: pet.notes ?? "",
          }}
        />
      </Card>
    </div>
  );
}
