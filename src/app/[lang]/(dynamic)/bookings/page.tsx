import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRange, reviewWindowOpen, type BookingStatus } from "@/lib/bookings";
import { formatEuro } from "@/lib/listings";
import { Card } from "@/components/ui";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.booking.listTitle };
}

type Row = { id: string; status: BookingStatus; start_date: string; end_date: string; total_cents: number; payout_cents: number; owner_id: string; completed_at: string | null; listing: { title: string } | { title: string }[] | null };

export default async function BookingsPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/bookings"));
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select("id, status, start_date, end_date, total_cents, payout_cents, owner_id, completed_at, listing:listings(title)")
    .or(`owner_id.eq.${profile.id},provider_id.eq.${profile.id}`)
    .order("start_date", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as Row[];
  const { data: myReviews } = await supabase.from("reviews").select("booking_id").eq("author_id", profile.id);
  const reviewed = new Set((myReviews ?? []).map((r) => r.booking_id));
  const needsReview = (r: Row) => r.status === "completed" && !reviewed.has(r.id) && reviewWindowOpen(r.completed_at);
  const mine = rows.filter((r) => r.owner_id === profile.id);
  const forMe = rows.filter((r) => r.owner_id !== profile.id);
  const bt = t.booking;
  const urgent = (s: BookingStatus) => s === "requested" || s === "accepted";

  const list = (items: Row[], asOwner: boolean) => (
    <ul className="space-y-3">
      {items.map((r) => {
        const title = (Array.isArray(r.listing) ? r.listing[0] : r.listing)?.title ?? "";
        return (
          <li key={r.id}>
            <Link href={href(`/bookings/${r.id}`)} className="block rounded-2xl bg-white p-4 ring-1 ring-cream-200 hover:bg-cream/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-navy">{title}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${urgent(r.status) ? "bg-amber-100 text-amber-900" : r.status === "paid" || r.status === "completed" ? "bg-mint-100 text-navy" : "bg-gray-100 text-gray-700"}`}>
                  {bt.status[r.status]}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{formatRange(r.start_date, r.end_date, locale)} · {formatEuro(asOwner ? r.total_cents : r.payout_cents, locale)}</p>
              {needsReview(r) && <p className="mt-2 text-sm font-bold text-amber-700">{t.reviews.leaveCta}</p>}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-extrabold text-navy">{bt.listTitle}</h1>
      {rows.length === 0 && <Card className="text-center text-muted">{bt.none}</Card>}
      {profile.role !== "owner" && forMe.length > 0 && (
        <section className="space-y-3"><h2 className="text-xl font-bold text-navy">{bt.asProvider}</h2>{list(forMe, false)}</section>
      )}
      {mine.length > 0 && (
        <section className="space-y-3"><h2 className="text-xl font-bold text-navy">{bt.asOwner}</h2>{list(mine, true)}</section>
      )}
    </div>
  );
}
