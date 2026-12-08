import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { brevoHealthy, requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/AdminNav";
import { Alert, Card } from "@/components/ui";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.title, robots: { index: false } };
}

export default async function AdminPage() {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin");
  const supabase = await createClient();
  const [pending, ids, users, paid, held, brevoOk] = await Promise.all([
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("status", "pending_review"),
    supabase.from("id_documents").select("id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "paid"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("payout_status", "held"),
    brevoHealthy(),
  ]);
  const tiles = [
    { label: t.admin.pendingCount, value: pending.count ?? 0, href: "/admin/listings" },
    { label: t.admin.idCount, value: ids.count ?? 0, href: "/admin/id-documents" },
    { label: t.admin.usersCount, value: users.count ?? 0, href: "/admin/users" },
    { label: t.admin.bookingsCount, value: paid.count ?? 0, href: "/admin/bookings?status=paid" },
    { label: t.admin.heldCount, value: held.count ?? 0, href: "/admin/bookings" },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{t.admin.title}</h1>
      <AdminNav t={t.admin} current="overview" />
      {brevoOk === false && <div className="mb-6"><Alert kind="error">{t.admin.brevoDown}</Alert></div>}
      <div className="grid gap-4 sm:grid-cols-3">
        {tiles.map((tile) => {
          const body = (
            <Card className="h-full">
              <p className="text-4xl font-extrabold text-navy">{tile.value}</p>
              <p className="mt-1 text-sm text-muted">{tile.label}</p>
            </Card>
          );
          return tile.href ? <Link key={tile.label} href={tile.href} className="hover:opacity-90">{body}</Link> : <div key={tile.label}>{body}</div>;
        })}
      </div>
    </div>
  );
}
