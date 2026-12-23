import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEuro, photoUrl, unitFor, type ListingStatus } from "@/lib/listings";
import { Card } from "@/components/ui";
import { StatusBadge } from "@/components/listings/StatusBadge";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.title };
}

export default async function DashboardPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard"));
  if (profile.role === "owner") redirect(href("/pets"));

  const supabase = await createClient();
  const { data: stripeState } = await supabase.from("profiles").select("stripe_charges_enabled, stripe_payouts_enabled").eq("id", profile.id).single();
  const stripeReady = !!stripeState?.stripe_charges_enabled && !!stripeState?.stripe_payouts_enabled;
  const { data: listings } = await supabase
    .from("listings")
    .select("id, title, service_type, price_cents, status, rejection_reason, has_own_pets, listing_photos(storage_path, position)")
    .eq("provider_id", profile.id)
    .order("created_at", { ascending: false });

  // Older listings were made before we asked about the carer's own pets.
  const askPets = profile.role === "carer" ? listings?.find((l) => l.status === "published" && l.has_own_pets === null) : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold text-navy">
          {t.dashboard.hello.replace("{name}", profile.full_name.split(" ")[0])}
        </h1>
        <Link href={href("/dashboard/listings/new")} className="rounded-full bg-navy px-5 py-2.5 font-bold text-white hover:bg-navy-700">
          + {t.dashboard.newListing}
        </Link>
      </div>

      {!stripeReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#635BFF]/10 p-4 ring-1 ring-[#635BFF]/30">
          <p className="font-semibold text-navy">💳 {t.payouts.banner}</p>
          <Link href={href("/dashboard/payouts")} className="rounded-full bg-[#635BFF] px-4 py-2 text-sm font-bold text-white">{t.payouts.bannerCta}</Link>
        </div>
      )}
      {askPets && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-mint-100 p-4 ring-1 ring-mint">
          <p className="font-semibold text-navy">🐾 {t.dashboard.petsBanner}</p>
          <Link href={`${href(`/dashboard/listings/${askPets.id}`)}?step=details`} className="rounded-full bg-navy px-4 py-2 text-sm font-bold text-white">{t.dashboard.petsBannerCta}</Link>
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        <Link href={href("/bookings")} className="rounded-full bg-white px-4 py-2 text-navy ring-1 ring-cream-200 hover:bg-cream">📅 {t.nav.bookings}</Link>
        <Link href={href("/inbox")} className="rounded-full bg-white px-4 py-2 text-navy ring-1 ring-cream-200 hover:bg-cream">💬 {t.nav.inbox}</Link>
        <Link href={href("/dashboard/payouts")} className="rounded-full bg-white px-4 py-2 text-navy ring-1 ring-cream-200 hover:bg-cream">💳 {t.dashboard.payouts}</Link>
      </div>

      <h2 className="text-xl font-bold text-navy">{t.dashboard.myListings}</h2>
      {!listings?.length ? (
        <Card className="text-center">
          <p className="text-5xl" aria-hidden="true">🐾</p>
          <p className="mt-4 text-muted">{t.dashboard.noListings}</p>
          <Link href={href("/dashboard/listings/new")} className="mt-6 inline-block rounded-full bg-mint px-6 py-3 font-bold text-navy hover:bg-mint-600">
            {t.dashboard.newListing}
          </Link>
        </Card>
      ) : (
        <ul className="space-y-4">
          {listings.map((l) => {
            const cover = [...(l.listing_photos ?? [])].sort((a, b) => a.position - b.position)[0];
            const status = l.status as ListingStatus;
            return (
              <li key={l.id}>
                <Card className="!p-4 sm:!p-5">
                  <div className="flex gap-4">
                    <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-cream-200 sm:h-24 sm:w-32">
                      {cover && <Image src={photoUrl(cover.storage_path)} alt="" fill sizes="128px" className="object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={status} label={t.status[status]} />
                        <span className="text-xs text-muted">{t.services[l.service_type as keyof typeof t.services].name}</span>
                      </div>
                      <h3 className="mt-1 truncate font-bold text-navy">{l.title || "—"}</h3>
                      <p className="text-sm text-muted">
                        {formatEuro(l.price_cents)} {t.units[unitFor(l.service_type)]}
                      </p>
                      {status === "pending_review" && <p className="mt-2 text-sm text-muted">{t.dashboard.pendingNote}</p>}
                      {status === "rejected" && (
                        <p className="mt-2 text-sm text-red-800">
                          {t.dashboard.rejectedNote} <em>{l.rejection_reason}</em>
                        </p>
                      )}
                      <div className="mt-3 flex gap-4 text-sm font-semibold">
                        <Link href={href(`/dashboard/listings/${l.id}`)} className="text-navy underline">{t.dashboard.edit}</Link>
                        <Link href={href(`/listings/${l.id}`)} className="text-navy underline">{t.dashboard.view}</Link>
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
