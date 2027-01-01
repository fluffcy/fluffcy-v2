import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { getCurrentProfile, signupPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LISTING_COLUMNS, unitFor, type Listing } from "@/lib/listings";
import { cyprusToday } from "@/lib/bookings";
import { BookingForm } from "@/components/bookings/BookingForm";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.booking.requestTitle };
}

export default async function BookPage({ params }: PageProps<"/[lang]/listings/[id]/book">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  // Most visitors without a session are new, so offer sign-up (it links to login too).
  const profile = await getCurrentProfile();
  if (!profile) redirect(signupPath(locale, href(`/listings/${id}/book`)));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: listing } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).eq("status", "published").maybeSingle<Listing>();
  if (!listing) notFound();
  if (listing.provider_id === profile.id || listing.booking_mode !== "request_and_pay") redirect(href(`/listings/${id}`));

  const today = cyprusToday();
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + 200 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: exceptions }, { data: booked }, { data: pets }, { data: providerRows }, { data: fee }, { data: minFee }] = await Promise.all([
    supabase.from("listing_availability").select("date, status").eq("listing_id", id).gte("date", today),
    supabase.rpc("listing_booked_days", { lid: id, from_date: today, to_date: until }),
    supabase.from("pets").select("id, name, species").eq("owner_id", profile.id).order("created_at"),
    supabase.rpc("public_profile", { pid: listing.provider_id }),
    supabase.rpc("setting_num", { k: "service_fee_pct" }),
    supabase.rpc("setting_num", { k: "min_service_fee_eur" }),
  ]);
  // Fully booked days count as unavailable.
  const blocked = [
    ...((exceptions ?? []) as { date: string; status: "open" | "blocked" }[]),
    ...((booked ?? []) as string[]).map((date) => ({ date, status: "blocked" as const })),
  ];
  const name = providerRows?.[0]?.first_name ?? "";
  const unit = unitFor(listing.service_type);
  const b = t.booking;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <Link href={href(`/listings/${id}`)} className="text-sm font-semibold text-navy underline">← {listing.title}</Link>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">{b.requestTitle}</h1>
        <p className="text-muted">{b.with.replace("{name}", name)} · {t.services[listing.service_type].name}</p>
      </div>
      <BookingForm
        listingId={id}
        service={listing.service_type}
        unitLabel={t.units[unit]}
        unitsWord={t.unitsPlural[unit]}
        priceCents={listing.price_cents ?? 0}
        feePct={Number(fee ?? 10)}
        minFeeCents={Math.round(Number(minFee ?? 0) * 100)}
        weekdays={listing.default_weekdays}
        blocked={blocked}
        today={today}
        pets={pets ?? []}
        providerName={name}
        addPetHref={`${href("/pets/new")}?next=${encodeURIComponent(href(`/listings/${id}/book`))}`}
        locale={locale}
        labels={{
          startDate: b.startDate, endDate: b.endDate, checkIn: b.checkIn, checkOut: b.checkOut, perDay: b.perDay,
          pets: b.pets, noPets: b.noPets, addPet: b.addPet, note: b.note, notePlaceholder: b.notePlaceholder,
          priceTitle: b.priceTitle, subtotal: b.subtotal, serviceFee: b.serviceFee, serviceFeeMin: b.serviceFeeMin, total: b.total, payNote: b.payNote,
          send: b.send, unavailableDays: b.unavailableDays, errors: b.errors,
        }}
        calendarLabels={{
          weekdaysShort: t.weekdays.short, prevMonth: t.listingForm.prevMonth, nextMonth: t.listingForm.nextMonth,
          legendOpen: t.listingForm.legendOpen, legendBlocked: t.listingForm.legendBlocked,
        }}
      />
    </div>
  );
}
