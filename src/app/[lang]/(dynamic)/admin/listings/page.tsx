import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/AdminNav";
import { StatusBadge } from "@/components/listings/StatusBadge";
import { Alert, Card } from "@/components/ui";
import type { ListingStatus } from "@/lib/listings";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.listings, robots: { index: false } };
}

const FILTERS: ListingStatus[] = ["pending_review", "published", "rejected", "draft", "closed"];

export default async function AdminListingsPage({ searchParams }: PageProps<"/[lang]/admin/listings">) {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/listings");
  const sp = await searchParams;
  const status: ListingStatus = FILTERS.includes(sp.status as ListingStatus) ? (sp.status as ListingStatus) : "pending_review";

  const supabase = await createClient();
  const { data: listings } = await supabase
    .from("listings")
    .select("id, title, service_type, status, submitted_at, created_at, provider:profiles!listings_provider_id_fkey(full_name)")
    .eq("status", status)
    .order(status === "pending_review" ? "submitted_at" : "created_at", { ascending: status === "pending_review" })
    .limit(100);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{t.admin.title}</h1>
      <AdminNav t={t.admin} current="listings" />
      {sp.done === "approved" && <div className="mb-4"><Alert kind="success">{t.admin.approved}</Alert></div>}
      {sp.done === "rejected" && <div className="mb-4"><Alert kind="info">{t.admin.rejected}</Alert></div>}

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={`/admin/listings?status=${f}`}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${f === status ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200"}`}
          >
            {t.admin.filter[f]}
          </Link>
        ))}
      </div>

      {!listings?.length ? (
        <Card className="text-center text-muted">{status === "pending_review" ? t.admin.noPending : "—"}</Card>
      ) : (
        <ul className="space-y-3">
          {listings.map((l) => {
            const provider = Array.isArray(l.provider) ? l.provider[0] : l.provider;
            return (
              <li key={l.id}>
                <Card className="!p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={l.status as ListingStatus} label={t.status[l.status as ListingStatus]} />
                        <span className="text-xs text-muted">{t.services[l.service_type as keyof typeof t.services].name}</span>
                      </div>
                      <p className="mt-1 truncate font-bold text-navy">{l.title}</p>
                      <p className="text-xs text-muted">
                        {t.admin.provider}: {provider?.full_name ?? "—"}
                        {l.submitted_at && ` · ${t.admin.submitted}: ${new Date(l.submitted_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`}
                      </p>
                    </div>
                    <Link href={`/admin/listings/${l.id}`} className="rounded-full bg-navy px-4 py-2 text-sm font-bold text-white">
                      {t.admin.open}
                    </Link>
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
