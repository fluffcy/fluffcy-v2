import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deletePet } from "@/app/actions/account";
import { Alert, Card, ConfirmButton } from "@/components/ui";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pets.title };
}

const speciesIcon: Record<string, string> = { dog: "🐶", cat: "🐱", bird: "🐦", rabbit: "🐰", other: "🐾" };

export default async function PetsPage({ searchParams }: PageProps<"/[lang]/pets">) {
  const { t, locale, href } = await getI18n();
  await requireProfile(locale, href("/pets"));
  const welcome = (await searchParams).welcome === "1";

  const supabase = await createClient();
  const { data: pets } = await supabase
    .from("pets")
    .select("id, name, species, breed, birth_year, size, notes")
    .order("created_at");

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold text-navy">{t.pets.title}</h1>
        <Link href={href("/pets/new")} className="rounded-full bg-navy px-5 py-2.5 font-bold text-white hover:bg-navy-700">
          + {t.pets.add}
        </Link>
      </div>

      {welcome && <Alert kind="success">{t.pets.welcome}</Alert>}

      {!pets?.length ? (
        <Card className="text-center">
          <p className="text-5xl" aria-hidden="true">🐾</p>
          <p className="mt-4 text-muted">{t.pets.empty}</p>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {pets.map((p) => (
            <li key={p.id}>
              <Card className="h-full !p-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint-100 text-2xl" aria-hidden="true">
                    {speciesIcon[p.species] ?? "🐾"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-lg font-bold text-navy">{p.name}</h2>
                    <p className="text-sm text-muted">
                      {[
                        t.pets.speciesOptions[p.species as keyof typeof t.pets.speciesOptions],
                        p.breed,
                        p.birth_year && t.pets.born.replace("{year}", String(p.birth_year)),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {p.notes && <p className="mt-2 line-clamp-3 text-sm">{p.notes}</p>}
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-4 text-sm font-semibold">
                  <Link href={href(`/pets/${p.id}`)} className="text-navy underline">{t.pets.edit}</Link>
                  <form action={deletePet}>
                    <input type="hidden" name="pet_id" value={p.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton message={t.pets.deleteConfirm} className="text-red-700 underline">{t.pets.delete}</ConfirmButton>
                  </form>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
