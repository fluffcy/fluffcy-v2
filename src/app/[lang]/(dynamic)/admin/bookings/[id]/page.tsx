import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { authUsersById, requireAdmin, stripeDashboardUrl } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminCancelBooking, adminPayCarerNow, adminRefundBooking, adminSetPayoutHold } from "@/app/actions/admin";
import { formatRange, type BookingStatus } from "@/lib/bookings";
import { formatEuro } from "@/lib/listings";
import { AdminNav } from "@/components/AdminNav";
import { Alert, Card, ConfirmButton, inputClass } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.bookings, robots: { index: false } };
}

export default async function AdminBookingPage({ params, searchParams }: PageProps<"/[lang]/admin/bookings/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  await requireAdmin(locale, `/admin/bookings/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = createAdminClient();
  const [{ data: b }, { data: refunds }, emails] = await Promise.all([
    db.from("bookings").select("*, listing:listings(id, title), owner:profiles!bookings_owner_id_fkey(id, full_name, phone), provider:profiles!bookings_provider_id_fkey(id, full_name, phone)").eq("id", id).maybeSingle(),
    db.from("refunds").select("amount_cents, carer_deduction_cents, reason, created_at").eq("booking_id", id).order("created_at"),
    authUsersById(),
  ]);
  if (!b) notFound();
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const listing = one(b.listing) as { id: string; title: string };
  const owner = one(b.owner) as { id: string; full_name: string; phone: string | null };
  const provider = one(b.provider) as { id: string; full_name: string; phone: string | null };
  const refunded = (refunds ?? []).reduce((s, r) => s + r.amount_cents, 0);
  const refundable = b.total_cents - refunded;
  const a = t.admin;
  const ab = a.booking;
  const status = b.status as BookingStatus;
  const paidLike = status === "paid" || status === "completed";
  const hidden = <input type="hidden" name="booking_id" value={id} />;
  const eur = (c: number) => (c / 100).toFixed(2);

  const person = (label: string, p: typeof owner) => (
    <div>
      <dt className="font-semibold text-navy">{label}</dt>
      <dd><Link href={`/admin/users/${p.id}`} className="underline">{p.full_name}</Link></dd>
      <dd className="break-all text-muted">{emails.get(p.id)?.email} · {p.phone ?? "—"}</dd>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="bookings" />
      {typeof sp.done === "string" && <div className="mb-4"><Alert kind="success">{(ab.done as Record<string, string>)[sp.done]}</Alert></div>}
      {typeof sp.error === "string" && <div className="mb-4"><Alert kind="error">{(ab.errors as Record<string, string>)[sp.error] ?? ""}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <p className="text-sm font-bold text-muted">{t.booking.status[status]}</p>
            <h2 className="text-2xl font-extrabold text-navy"><Link href={`/admin/listings/${listing.id}`} className="underline">{listing.title}</Link></h2>
            <p className="text-muted">{formatRange(b.start_date, b.end_date)} · {b.quantity}×</p>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              {person(ab.owner, owner)}
              {person(ab.provider, provider)}
            </dl>
            {b.note && <p className="mt-4 whitespace-pre-line rounded-2xl bg-cream/60 p-3 text-sm">{b.note}</p>}
            {b.conversation_id && <p className="mt-3 text-sm text-muted">Conversation: {b.conversation_id.slice(0, 8)}…</p>}
          </Card>

          <Card>
            <h3 className="mb-3 font-bold text-navy">{ab.money}</h3>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">{ab.total}</dt><dd className="font-bold">{formatEuro(b.total_cents)}</dd></div>
              <div><dt className="text-muted">{ab.fee}</dt><dd>{formatEuro(b.service_fee_cents + b.commission_cents)}</dd></div>
              <div><dt className="text-muted">{ab.payout}</dt><dd>{formatEuro(b.payout_cents)}</dd></div>
              <div><dt className="text-muted">{ab.payoutStatus}</dt><dd>{(ab.payoutStatuses as Record<string, string>)[b.payout_status]}</dd></div>
              <div><dt className="text-muted">{ab.refunded}</dt><dd>{formatEuro(refunded)}</dd></div>
            </dl>
            {b.stripe_payment_intent_id && (
              <a href={stripeDashboardUrl(`payments/${b.stripe_payment_intent_id}`)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-semibold text-navy underline">{ab.stripeLink} ↗</a>
            )}
            {!!refunds?.length && (
              <div className="mt-4">
                <h4 className="text-sm font-semibold text-navy">{ab.history}</h4>
                <ul className="mt-1 space-y-1 text-sm text-muted">
                  {refunds.map((r, i) => (
                    <li key={i}>{new Date(r.created_at).toLocaleString("en-GB")}: −{formatEuro(r.amount_cents)} owner, −{formatEuro(r.carer_deduction_cents)} carer{r.reason ? ` — ${r.reason}` : ""}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          {(status === "requested" || status === "accepted") && (
            <Card className="space-y-2">
              <h3 className="font-bold text-navy">{ab.cancelTitle}</h3>
              <p className="text-sm text-muted">{ab.cancelText}</p>
              <form action={adminCancelBooking}>{hidden}<ConfirmButton message={ab.cancelConfirm} className="rounded-full border-2 border-red-700 px-4 py-2 font-bold text-red-700">{ab.cancel}</ConfirmButton></form>
            </Card>
          )}

          {paidLike && refundable > 0 && (
            <Card>
              <h3 className="font-bold text-navy">{ab.refundTitle}</h3>
              <p className="mt-1 text-xs text-muted">{ab.refundText}</p>
              <form action={adminRefundBooking} className="mt-3 space-y-3 text-sm">
                {hidden}
                <label className="block font-semibold text-navy">
                  {ab.refundAmount} <span className="font-normal text-muted">({ab.maxRefund.replace("{amount}", formatEuro(refundable))})</span>
                  <input name="amount" inputMode="decimal" defaultValue={eur(refundable)} className={`${inputClass} mt-1 py-2`} />
                </label>
                <label className="block font-semibold text-navy">
                  {ab.carerDeduction} <span className="font-normal text-muted">({ab.maxDeduction.replace("{amount}", formatEuro(b.payout_cents))})</span>
                  <input name="carer_deduction" inputMode="decimal" defaultValue={eur(b.payout_cents)} className={`${inputClass} mt-1 py-2`} />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="cancel" defaultChecked className="h-4 w-4 accent-navy" /> {ab.alsoCancel}
                </label>
                <label className="block font-semibold text-navy">
                  {ab.reason}
                  <textarea name="reason" rows={2} maxLength={1000} className={`${inputClass} mt-1 min-h-16 font-normal`} />
                </label>
                <ConfirmButton message={ab.refundConfirm} className="w-full rounded-full bg-red-700 px-4 py-2.5 font-bold text-white">{ab.refund}</ConfirmButton>
              </form>
            </Card>
          )}

          {paidLike && ["pending", "held"].includes(b.payout_status) && (
            <Card className="space-y-2">
              <form action={adminSetPayoutHold}>
                {hidden}
                <input type="hidden" name="hold" value={b.payout_status === "held" ? "0" : "1"} />
                <button className="w-full rounded-full border-2 border-navy px-4 py-2 font-bold text-navy">{b.payout_status === "held" ? ab.release : ab.hold}</button>
              </form>
            </Card>
          )}
          {["paid", "completed", "cancelled"].includes(status) && ["pending", "held"].includes(b.payout_status) && b.payout_cents > 0 && b.stripe_charge_id && (
            <Card>
              <form action={adminPayCarerNow}>{hidden}<ConfirmButton message={ab.payNowConfirm} className="w-full rounded-full bg-mint px-4 py-2 font-bold text-navy">{ab.payNow} ({formatEuro(b.payout_cents)})</ConfirmButton></form>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
