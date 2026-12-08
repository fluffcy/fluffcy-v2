import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { authUsersById, requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { setUserAdmin, setUserSuspended } from "@/app/actions/admin";
import { formatRange, type BookingStatus } from "@/lib/bookings";
import { formatEuro, type ListingStatus } from "@/lib/listings";
import { AdminNav } from "@/components/AdminNav";
import { StatusBadge } from "@/components/listings/StatusBadge";
import { Alert, Card, ConfirmButton } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.users, robots: { index: false } };
}

export default async function AdminUserPage({ params, searchParams }: PageProps<"/[lang]/admin/users/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const me = await requireAdmin(locale, `/admin/users/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = createAdminClient();
  const [{ data: u }, emails, { data: listings }, { data: bookings }, { data: docs }] = await Promise.all([
    db.from("profiles").select("*").eq("id", id).maybeSingle(),
    authUsersById(),
    db.from("listings").select("id, title, status").eq("provider_id", id).order("created_at", { ascending: false }),
    db.from("bookings").select("id, status, start_date, end_date, total_cents, owner_id").or(`owner_id.eq.${id},provider_id.eq.${id}`).order("created_at", { ascending: false }).limit(50),
    db.from("id_documents").select("id, status, created_at").eq("user_id", id).order("created_at", { ascending: false }),
  ]);
  if (!u) notFound();
  const auth = emails.get(id);
  const a = t.admin;
  const au = a.user;
  const isSelf = me.id === id;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="users" />
      {typeof sp.done === "string" && <div className="mb-4"><Alert kind="success">{(au.done as Record<string, string>)[sp.done]}</Alert></div>}
      {typeof sp.error === "string" && <div className="mb-4"><Alert kind="error">{(au.errors as Record<string, string>)[sp.error] ?? ""}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <h2 className="text-2xl font-extrabold text-navy">
              {u.full_name}
              {u.is_admin && <span className="ml-2 align-middle rounded-full bg-navy px-2 py-0.5 text-xs font-bold text-white">{a.adminBadge}</span>}
              {u.suspended_at && <span className="ml-2 align-middle rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">{a.suspended}</span>}
            </h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold text-navy">{au.email}</dt><dd className="break-all">{auth?.email} {auth?.confirmed ? "✓" : ""}</dd></div>
              <div><dt className="font-semibold text-navy">{au.phone}</dt><dd>{u.phone ?? "—"}</dd></div>
              <div><dt className="font-semibold text-navy">{au.role}</dt><dd>{t.auth.roles[u.role as "owner" | "carer" | "vet"].name}</dd></div>
              <div><dt className="font-semibold text-navy">{a.joined}</dt><dd>{new Date(u.created_at).toLocaleString("en-GB")}</dd></div>
              {u.role !== "owner" && (
                <div><dt className="font-semibold text-navy">{au.stripe}</dt><dd>{u.stripe_charges_enabled && u.stripe_payouts_enabled ? `✅ ${au.stripeReady}` : au.stripeNot}</dd></div>
              )}
            </dl>
          </Card>

          {!!listings?.length && (
            <Card>
              <h3 className="mb-3 font-bold text-navy">{au.listings}</h3>
              <ul className="space-y-2 text-sm">
                {listings.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2">
                    <Link href={`/admin/listings/${l.id}`} className="font-semibold text-navy underline">{l.title}</Link>
                    <StatusBadge status={l.status as ListingStatus} label={t.status[l.status as ListingStatus]} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {!!bookings?.length && (
            <Card>
              <h3 className="mb-3 font-bold text-navy">{au.bookings}</h3>
              <ul className="space-y-2 text-sm">
                {bookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-navy underline">{formatRange(b.start_date, b.end_date)}</Link>
                    <span className="text-muted">{b.owner_id === id ? t.booking.asOwner : t.booking.asProvider} · {formatEuro(b.total_cents)} · {t.booking.status[b.status as BookingStatus]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {!!docs?.length && (
            <Card>
              <h3 className="mb-3 font-bold text-navy">{au.idDocs}</h3>
              <ul className="space-y-1 text-sm">
                {docs.map((d) => <li key={d.id}>{t.listingForm.idStatus[d.status as "submitted" | "verified" | "rejected"]} · {new Date(d.created_at).toLocaleDateString("en-GB")}</li>)}
              </ul>
              <Link href="/admin/id-documents" className="mt-2 inline-block text-sm font-semibold text-navy underline">{a.nav.idDocs} →</Link>
            </Card>
          )}
        </div>

        {!isSelf && (
          <aside className="space-y-3">
            <Card className="space-y-3">
              <form action={setUserSuspended}>
                <input type="hidden" name="user_id" value={id} />
                <input type="hidden" name="suspend" value={u.suspended_at ? "0" : "1"} />
                {u.suspended_at ? (
                  <button className="w-full rounded-full bg-mint px-4 py-2.5 font-bold text-navy">{au.unsuspend}</button>
                ) : (
                  <ConfirmButton message={au.suspendConfirm} className="w-full rounded-full border-2 border-red-700 px-4 py-2.5 font-bold text-red-700 hover:bg-red-50">{au.suspend}</ConfirmButton>
                )}
              </form>
              <form action={setUserAdmin}>
                <input type="hidden" name="user_id" value={id} />
                <input type="hidden" name="admin" value={u.is_admin ? "0" : "1"} />
                <ConfirmButton message={au.adminConfirm} className="w-full rounded-full border-2 border-navy px-4 py-2.5 font-bold text-navy hover:bg-cream">{u.is_admin ? au.removeAdmin : au.makeAdmin}</ConfirmButton>
              </form>
            </Card>
          </aside>
        )}
      </div>
    </div>
  );
}
