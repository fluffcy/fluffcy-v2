import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatRange, type BookingStatus } from "@/lib/bookings";
import { formatEuro } from "@/lib/listings";
import { AdminNav } from "@/components/AdminNav";
import { Card } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.bookings, robots: { index: false } };
}

const STATUSES: BookingStatus[] = ["requested", "accepted", "paid", "completed", "cancelled", "refunded", "declined", "expired"];

export default async function AdminBookingsPage({ searchParams }: PageProps<"/[lang]/admin/bookings">) {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/bookings");
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as BookingStatus) ? (sp.status as BookingStatus) : null;
  let q = createAdminClient()
    .from("bookings")
    .select("id, status, start_date, end_date, total_cents, payout_status, listing:listings(title), owner:profiles!bookings_owner_id_fkey(full_name), provider:profiles!bookings_provider_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const a = t.admin;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="bookings" />
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/bookings" className={`rounded-full px-3 py-1.5 text-xs font-bold ${!status ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200"}`}>All</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/admin/bookings?status=${s}`} className={`rounded-full px-3 py-1.5 text-xs font-bold ${status === s ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200"}`}>
            {t.booking.status[s]}
          </Link>
        ))}
      </div>
      {!data?.length ? (
        <Card className="text-center text-muted">{a.noResults}</Card>
      ) : (
        <ul className="divide-y divide-cream-200 overflow-hidden rounded-3xl bg-white ring-1 ring-cream-200">
          {data.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-cream/50">
                <span className="min-w-0">
                  <span className="font-bold text-navy">{one(b.listing)?.title}</span>
                  <span className="block text-sm text-muted">{one(b.owner)?.full_name} → {one(b.provider)?.full_name} · {formatRange(b.start_date, b.end_date)}</span>
                </span>
                <span className="text-right text-sm">
                  <span className="font-bold text-navy">{formatEuro(b.total_cents)}</span>
                  <span className="block text-xs text-muted">{t.booking.status[b.status as BookingStatus]}{b.payout_status === "held" ? " · ⏸" : ""}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
