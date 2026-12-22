import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { dateLocale } from "@/i18n/config";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLUMNS, formatDeadline, formatRange, reviewDeadline, reviewWindowOpen, type Booking } from "@/lib/bookings";
import { formatEuro, unitFor } from "@/lib/listings";
import type { ServiceCode } from "@/lib/services";
import { confirmCheckoutSession, stripeConfigured } from "@/lib/stripe";
import { emailBookingEvent } from "@/lib/email";
import { acceptBooking, cancelBookingRequest, declineBooking } from "@/app/actions/bookings";
import { payBooking } from "@/app/actions/payments";
import { Alert, Card, ConfirmButton, inputClass } from "@/components/ui";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { Stars } from "@/components/reviews/Stars";
import { TrackEvent } from "@/components/Tracking";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.booking.listTitle };
}

const tone: Record<string, string> = {
  requested: "bg-amber-100 text-amber-900", accepted: "bg-amber-100 text-amber-900",
  paid: "bg-mint-100 text-navy ring-1 ring-mint", completed: "bg-mint-100 text-navy",
  declined: "bg-gray-100 text-gray-700", expired: "bg-gray-100 text-gray-700", cancelled: "bg-gray-100 text-gray-700", refunded: "bg-gray-100 text-gray-700",
};

export default async function BookingPage({ params, searchParams }: PageProps<"/[lang]/bookings/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href(`/bookings/${id}`));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  // Back from Stripe Checkout: confirm the payment right away (the webhook does the same, whichever is first).
  if (sp.paid === "1" && typeof sp.session === "string" && stripeConfigured()) {
    try {
      const r = await confirmCheckoutSession(sp.session);
      if (r.paid && r.bookingId === id) await emailBookingEvent(id, "paid");
    } catch (e) {
      console.error("[stripe] confirm on return failed", e);
    }
  }

  const { data: booking } = await supabase.from("bookings").select(`${BOOKING_COLUMNS}, listing:listings(title, service_type)`).eq("id", id).maybeSingle();
  if (!booking) notFound(); // RLS: only the owner, the provider and admins can see it
  const b = booking as Booking & { listing: { title: string; service_type: ServiceCode } | { title: string; service_type: ServiceCode }[] };
  const listing = Array.isArray(b.listing) ? b.listing[0] : b.listing;
  const isOwner = b.owner_id === profile.id;
  const isProvider = b.provider_id === profile.id;

  const [{ data: pets }, { data: names }, { data: contact }, { data: me }, { data: reviews }, { data: ownerRating }] = await Promise.all([
    supabase.from("booking_pets").select("pet:pets(id, name, species, breed, size, notes)").eq("booking_id", id),
    supabase.rpc("public_profile", { pid: isOwner ? b.provider_id : b.owner_id }),
    supabase.rpc("booking_contact", { bid: id }),
    supabase.from("profiles").select("stripe_charges_enabled, stripe_payouts_enabled").eq("id", profile.id).single(),
    supabase.from("reviews").select("author_id, rating, body, created_at").eq("booking_id", id),
    isProvider ? supabase.rpc("owner_rating", { oid: b.owner_id }) : Promise.resolve({ data: null }),
  ]);
  const myReview = reviews?.find((r) => r.author_id === profile.id);
  const theirReview = reviews?.find((r) => r.author_id !== profile.id);
  const deadline14 = reviewDeadline(b.completed_at);
  const canReview = b.status === "completed" && !myReview && reviewWindowOpen(b.completed_at);
  const rv = t.reviews;
  const owRating = (ownerRating as { avg_rating: number | null; review_count: number }[] | null)?.[0];
  const other = names?.[0]?.first_name ?? "";
  const bt = t.booking;
  const unit = unitFor(listing.service_type);
  const deadline = formatDeadline(b.expires_at, locale);
  const fill = (s: string) => s.replace("{name}", other).replace("{time}", deadline).replace("{payout}", formatEuro(b.payout_cents, locale));
  const explain =
    b.status === "requested" ? fill(isOwner ? bt.explain.requested_owner : bt.explain.requested_provider)
    : b.status === "accepted" ? fill(isOwner ? bt.explain.accepted_owner : bt.explain.accepted_provider)
    : b.status === "paid" ? fill(isOwner ? bt.explain.paid_owner : bt.explain.paid_provider)
    : bt.explain[b.status as "completed" | "declined" | "expired" | "cancelled" | "refunded"];
  const stripeReady = !!me?.stripe_charges_enabled && !!me?.stripe_payouts_enabled;
  const hidden = (
    <>
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="locale" value={locale} />
    </>
  );
  const err = typeof sp.error === "string" ? (bt.errors as Record<string, string>)[sp.error] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link href={href("/bookings")} className="text-sm font-semibold text-navy underline">← {bt.listTitle}</Link>
      {sp.paid === "1" && b.status === "paid" && <Alert kind="success">{bt.paidThanks}</Alert>}
      {sp.paid === "1" && b.status === "paid" && isOwner && (
        <TrackEvent name="Purchase" id={b.id} params={{ value: b.total_cents / 100, currency: "EUR" }} />
      )}
      {err && <Alert kind="error">{err}</Alert>}

      <div>
        <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${tone[b.status]}`}>{bt.status[b.status]}</span>
        <h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">{listing.title}</h1>
        <p className="text-muted">{bt.with.replace("{name}", other)}</p>
        <p className="mt-3 font-semibold text-navy">{explain}</p>
        {b.status === "declined" && b.decline_reason && <p className="mt-1 text-sm text-muted">“{b.decline_reason}”</p>}
      </div>

      {/* Reviews (after a completed booking) */}
      {b.status === "completed" && (
        <Card className="space-y-5">
          {canReview && deadline14 && (
            <div>
              <h2 className="text-lg font-bold text-navy">{rv.leaveTitle}</h2>
              <p className="mb-4 text-sm text-muted">
                {(isOwner ? rv.leaveOwner : rv.leaveProvider).replace("{name}", other)}{" "}
                {rv.deadline.replace("{date}", deadline14.toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short", timeZone: "Asia/Nicosia" }))}
              </p>
              <ReviewForm bookingId={id} labels={{ rating: rv.rating, stars: rv.stars, body: rv.body, bodyPlaceholder: rv.bodyPlaceholder, submit: rv.submit, thanks: rv.thanks, errors: rv.errors }} />
            </div>
          )}
          {myReview && (
            <div>
              <h3 className="text-sm font-semibold text-navy">{rv.yours}</h3>
              <div className="mt-1"><Stars rating={myReview.rating} /></div>
              {myReview.body && <p className="mt-1 whitespace-pre-line text-sm">{myReview.body}</p>}
            </div>
          )}
          {theirReview && (
            <div>
              <h3 className="text-sm font-semibold text-navy">{rv.theirs.replace("{name}", other)}</h3>
              <div className="mt-1"><Stars rating={theirReview.rating} /></div>
              {theirReview.body && <p className="mt-1 whitespace-pre-line text-sm">{theirReview.body}</p>}
            </div>
          )}
        </Card>
      )}

      {/* Carers see how other carers rated this owner */}
      {isProvider && b.status === "requested" && (
        <p className="text-sm text-muted">
          {owRating?.review_count ? <>{rv.ownerRating}: <Stars rating={Number(owRating.avg_rating)} count={owRating.review_count} /></> : rv.noOwnerRating}
        </p>
      )}

      {/* Actions */}
      {(isProvider && b.status === "requested") && (
        <Card className="space-y-4">
          {stripeReady ? (
            <form action={acceptBooking}>{hidden}<button className="w-full rounded-full bg-mint px-6 py-3 font-bold text-navy hover:bg-mint-600 sm:w-auto">{bt.accept}</button></form>
          ) : (
            <Alert kind="info">
              {bt.errors.stripe} <Link href={href("/dashboard/payouts")} className="font-semibold underline">{bt.connectFirst}</Link>
            </Alert>
          )}
          <form action={declineBooking} className="space-y-2">
            {hidden}
            <label className="block text-sm font-semibold text-navy">
              {bt.declineReason}
              <textarea name="reason" rows={3} maxLength={1000} className={`${inputClass} mt-1 block min-h-20 font-normal`} />
            </label>
            <button className="rounded-full border-2 border-red-700 px-5 py-2 font-bold text-red-700 hover:bg-red-50">{bt.decline}</button>
          </form>
        </Card>
      )}
      {isOwner && b.status === "accepted" && (
        <Card>
          <form action={payBooking}>{hidden}
            <button className="w-full rounded-full bg-navy px-6 py-3.5 text-lg font-bold text-white hover:bg-navy-700">🔒 {bt.pay.replace("{amount}", formatEuro(b.total_cents, locale))}</button>
          </form>
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-navy">{bt.details}</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold text-navy">{bt.service}</dt><dd>{t.services[listing.service_type].name}</dd></div>
          <div><dt className="font-semibold text-navy">{bt.when}</dt><dd>{formatRange(b.start_date, b.end_date, locale)}</dd></div>
          <div><dt className="font-semibold text-navy">{bt.quantity}</dt><dd>{b.quantity} {b.quantity === 1 ? t.unitsOne[unit] : t.unitsPlural[unit]}</dd></div>
        </dl>
        {!!pets?.length && (
          <div>
            <h3 className="text-sm font-semibold text-navy">{bt.petsTitle}</h3>
            <ul className="mt-2 space-y-2">
              {pets.map((row) => {
                const p = Array.isArray(row.pet) ? row.pet[0] : row.pet;
                if (!p) return null;
                return (
                  <li key={p.id} className="rounded-2xl bg-cream/60 p-3 text-sm">
                    <strong className="text-navy">{p.name}</strong> · {t.pets.speciesOptions[p.species as keyof typeof t.pets.speciesOptions]}{p.breed ? ` · ${p.breed}` : ""}
                    {p.notes && <p className="mt-1 text-muted">{p.notes}</p>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {b.note && (
          <div>
            <h3 className="text-sm font-semibold text-navy">{bt.noteTitle}</h3>
            <p className="mt-1 whitespace-pre-line text-sm">{b.note}</p>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-navy">{bt.priceTitle}</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between"><dt>{bt.subtotal.replace("{qty}", String(b.quantity)).replace("{price}", `${formatEuro(b.unit_price_cents, locale)} ${t.units[unit]}`)}</dt><dd>{formatEuro(b.subtotal_cents, locale)}</dd></div>
          {isOwner && <div className="flex justify-between text-muted"><dt>{b.service_fee_cents > Math.round((b.subtotal_cents * Number(b.service_fee_pct)) / 100) ? bt.serviceFeeMin.replace("{min}", formatEuro(b.service_fee_cents, locale)) : bt.serviceFee.replace("{pct}", String(Number(b.service_fee_pct)))}</dt><dd>{formatEuro(b.service_fee_cents, locale)}</dd></div>}
          {isOwner && <div className="flex justify-between border-t border-cream-200 pt-2 font-extrabold text-navy"><dt>{bt.total}</dt><dd>{formatEuro(b.total_cents, locale)}</dd></div>}
          {isProvider && <div className="flex justify-between border-t border-cream-200 pt-2 font-extrabold text-navy"><dt>{bt.yourPayout}</dt><dd>{formatEuro(b.payout_cents, locale)}</dd></div>}
        </dl>
      </Card>

      {!!contact?.length && (
        <Card>
          <h2 className="text-lg font-bold text-navy">{bt.contact}</h2>
          <p className="mt-2 text-sm">{contact[0].full_name}</p>
          {contact[0].phone && <p className="text-sm">{bt.phone}: <a href={`tel:${contact[0].phone}`} className="font-semibold text-navy underline">{contact[0].phone}</a></p>}
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-4">
        {b.conversation_id && (
          <Link href={href(`/inbox/${b.conversation_id}`)} className="rounded-full border-2 border-navy px-5 py-2.5 font-bold text-navy hover:bg-cream">💬 {bt.conversation}</Link>
        )}
        {isOwner && (b.status === "requested" || b.status === "accepted") && (
          <form action={cancelBookingRequest}>{hidden}<ConfirmButton message={bt.cancelConfirm} className="text-sm font-semibold text-red-700 underline">{bt.cancel}</ConfirmButton></form>
        )}
      </div>
    </div>
  );
}
