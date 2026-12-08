import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getI18n } from "@/i18n/dictionaries";
import { dateLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { SERVICE_TYPES, type ServiceCode } from "@/lib/services";
import { formatEuro, photoUrl, unitFor } from "@/lib/listings";
import { Card } from "@/components/ui";
import { Stars } from "@/components/reviews/Stars";

// Public profile of a carer/vet. Renders per request (it's small and always up to date).
export const instant = false;

const loadProvider = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_profile", { pid: id });
  return (data as { first_name: string; member_since: string }[] | null)?.[0] ?? null;
});

export async function generateMetadata({ params }: PageProps<"/[lang]/providers/[id]">): Promise<Metadata> {
  const p = await loadProvider((await params).id);
  return p ? { title: p.first_name } : {};
}

type Review = { id: string; rating: number; body: string; created_at: string; author_first_name: string };

export default async function ProviderPage({ params }: PageProps<"/[lang]/providers/[id]">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  const provider = await loadProvider(id);
  if (!provider) notFound();

  const supabase = await createClient();
  const [{ data: listings }, { data: ratingRows }] = await Promise.all([
    supabase
      .from("listings")
      .select("id, title, service_type, price_cents, area, listing_photos(storage_path, position)")
      .eq("provider_id", id)
      .eq("status", "published")
      .order("position", { referencedTable: "listing_photos" })
      .limit(1, { referencedTable: "listing_photos" }),
    supabase.rpc("provider_rating", { pid: id }),
  ]);
  const reviewLists = await Promise.all((listings ?? []).map((l) => supabase.rpc("listing_reviews", { lid: l.id, max_rows: 20 })));
  const reviews = reviewLists
    .flatMap((r) => (r.data ?? []) as Review[])
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 30);
  const rating = (ratingRows as { avg_rating: number | null; review_count: number }[] | null)?.[0];
  const pr = t.provider;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-mint-100 text-2xl font-extrabold text-navy">
          {provider.first_name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <h1 className="text-3xl font-extrabold text-navy">{provider.first_name}</h1>
          <p className="text-sm text-muted">{pr.memberSince.replace("{year}", String(new Date(provider.member_since).getFullYear()))}</p>
          {rating?.review_count ? <Stars rating={Number(rating.avg_rating)} count={rating.review_count} /> : null}
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-navy">{pr.listings}</h2>
        {!listings?.length ? (
          <Card className="text-sm text-muted">{pr.noListings}</Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {listings.map((l) => {
              const svc = SERVICE_TYPES.find((s) => s.code === l.service_type)!;
              const cover = l.listing_photos?.[0]?.storage_path;
              return (
                <li key={l.id}>
                  <Link href={href(`/listings/${l.id}`)} className="block overflow-hidden rounded-3xl bg-white ring-1 ring-cream-200 hover:shadow-md">
                    <div className="relative aspect-[16/9] bg-cream-200">
                      {cover ? <Image src={photoUrl(cover)} alt="" fill sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" /> : <span className="flex h-full items-center justify-center text-4xl">{svc.icon}</span>}
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-semibold text-mint-600">{svc.icon} {t.services[l.service_type as ServiceCode].name}</p>
                      <p className="font-bold text-navy">{l.title}</p>
                      <p className="text-sm text-muted">{formatEuro(l.price_cents, locale)} {t.units[unitFor(l.service_type as ServiceCode)]}{l.area ? ` · ${l.area}` : ""}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-navy">{pr.reviews}</h2>
        <Card>
          {reviews.length === 0 ? (
            <p className="text-sm text-muted">{t.reviews.none}</p>
          ) : (
            <ul className="divide-y divide-cream-200">
              {reviews.map((r) => (
                <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <strong className="text-navy">{r.author_first_name}</strong>
                    <Stars rating={r.rating} />
                    <span className="text-muted">· {new Date(r.created_at).toLocaleDateString(dateLocale(locale), { month: "long", year: "numeric" })}</span>
                  </div>
                  {r.body && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{r.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
