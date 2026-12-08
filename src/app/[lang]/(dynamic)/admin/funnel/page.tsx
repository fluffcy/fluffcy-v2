import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { authUsersById, requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminNav } from "@/components/AdminNav";
import { Card } from "@/components/ui";

// Where do new sign-ups get stuck? Built from our own data, so it counts everyone
// (also people who declined cookies). Imported Sharetribe accounts are left out.
export const instant = false;

const PERIODS = [7, 30, 90] as const;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.funnel, robots: { index: false } };
}

export default async function AdminFunnelPage({ searchParams }: PageProps<"/[lang]/admin/funnel">) {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/funnel");
  const sp = await searchParams;
  const days = PERIODS.find((p) => String(p) === sp.days) ?? 30;
  const since = daysAgo(days);

  const db = createAdminClient();
  const { data: people } = await db.from("profiles").select("id, role").gte("created_at", since).is("sharetribe_user_id", null).limit(10000);
  const ids = (people ?? []).map((p) => p.id);
  const none = ["00000000-0000-0000-0000-000000000000"];
  const [users, pets, listings, bookings] = await Promise.all([
    authUsersById(),
    db.from("pets").select("owner_id").in("owner_id", ids.length ? ids : none),
    db.from("listings").select("provider_id, status, submitted_at").in("provider_id", ids.length ? ids : none),
    db.from("bookings").select("owner_id, paid_at").in("owner_id", ids.length ? ids : none),
  ]);
  const has = (rows: { [k: string]: unknown }[] | null, col: string, ok: (r: { [k: string]: unknown }) => boolean = () => true) =>
    new Set((rows ?? []).filter(ok).map((r) => r[col] as string));
  const withPet = has(pets.data, "owner_id");
  const requested = has(bookings.data, "owner_id");
  const paid = has(bookings.data, "owner_id", (r) => !!r.paid_at);
  const started = has(listings.data, "provider_id");
  const submitted = has(listings.data, "provider_id", (r) => !!r.submitted_at || r.status === "pending_review" || r.status === "published");
  const published = has(listings.data, "provider_id", (r) => r.status === "published");

  const f = t.admin.funnel;
  const owners = (people ?? []).filter((p) => p.role === "owner").map((p) => p.id);
  const providers = (people ?? []).filter((p) => p.role !== "owner").map((p) => p.id);
  const verified = (list: string[]) => list.filter((id) => users.get(id)?.confirmed).length;
  const count = (list: string[], set: Set<string>) => list.filter((id) => set.has(id)).length;

  const funnels = [
    {
      title: f.owners,
      steps: [
        [f.signedUp, owners.length],
        [f.verified, verified(owners)],
        [f.addedPet, count(owners, withPet)],
        [f.requestedBooking, count(owners, requested)],
        [f.paidBooking, count(owners, paid)],
      ] as [string, number][],
    },
    {
      title: f.providers,
      steps: [
        [f.signedUp, providers.length],
        [f.verified, verified(providers)],
        [f.startedListing, count(providers, started)],
        [f.submittedListing, count(providers, submitted)],
        [f.publishedListing, count(providers, published)],
      ] as [string, number][],
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{t.admin.title}</h1>
      <AdminNav t={t.admin} current="funnel" />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <p className="mr-2 text-sm text-muted">{f.intro}</p>
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/funnel?days=${p}`}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${p === days ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200"}`}
          >
            {f.lastDays.replace("{days}", String(p))}
          </Link>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {funnels.map((fn) => {
          const top = fn.steps[0][1];
          return (
            <Card key={fn.title}>
              <h2 className="mb-4 text-xl font-extrabold text-navy">{fn.title}</h2>
              <ol className="space-y-3">
                {fn.steps.map(([label, n], i) => {
                  const pct = top ? Math.round((n / top) * 100) : 0;
                  const prev = i > 0 ? fn.steps[i - 1][1] : n;
                  const lost = prev - n;
                  return (
                    <li key={label}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-semibold text-navy">{i + 1}. {label}</span>
                        <span className="text-muted"><strong className="text-navy">{n}</strong> · {pct}%</span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-cream">
                        <div className="h-full rounded-full bg-mint" style={{ width: `${pct}%` }} />
                      </div>
                      {i > 0 && lost > 0 && <p className="mt-1 text-xs text-muted">{f.stuck.replace("{n}", String(lost))}</p>}
                    </li>
                  );
                })}
              </ol>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
