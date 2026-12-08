import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminNav } from "@/components/AdminNav";
import { Card } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.log, robots: { index: false } };
}

export default async function AdminLogPage() {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/log");
  const { data } = await createAdminClient()
    .from("admin_audit_log")
    .select("id, action, target_type, target_id, details, created_at, admin:profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(300);
  const a = t.admin;
  const href = (type: string | null, tid: string | null) =>
    type === "booking" ? `/admin/bookings/${tid}` : type === "user" ? `/admin/users/${tid}` : type === "listing" ? `/admin/listings/${tid}` : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="log" />
      <p className="mb-4 text-sm text-muted">{a.logPage.intro}</p>
      {!data?.length ? (
        <Card className="text-center text-muted">{a.noResults}</Card>
      ) : (
        <ul className="divide-y divide-cream-200 overflow-hidden rounded-3xl bg-white text-sm ring-1 ring-cream-200">
          {data.map((r) => {
            const admin = Array.isArray(r.admin) ? r.admin[0] : r.admin;
            const link = href(r.target_type, r.target_id);
            const details = r.details && Object.keys(r.details).length ? JSON.stringify(r.details) : "";
            return (
              <li key={r.id} className="p-3">
                <span className="text-muted">{new Date(r.created_at).toLocaleString("en-GB")}</span> ·{" "}
                <strong className="text-navy">{admin?.full_name ?? "—"}</strong> · <code className="rounded bg-cream px-1">{r.action}</code>
                {link && <> · <a href={link} className="underline">{r.target_type}</a></>}
                {details && <span className="block truncate text-xs text-muted">{details}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
