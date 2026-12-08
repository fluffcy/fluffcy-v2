import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { authUsersById, requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminNav } from "@/components/AdminNav";
import { Card, inputClass } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.users, robots: { index: false } };
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/[lang]/admin/users">) {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/users");
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const role = typeof sp.role === "string" && ["owner", "carer", "vet"].includes(sp.role) ? sp.role : "";

  const [{ data: profiles }, emails] = await Promise.all([
    createAdminClient().from("profiles").select("id, full_name, phone, role, is_admin, suspended_at, created_at").order("created_at", { ascending: false }).limit(2000),
    authUsersById(),
  ]);
  const rows = (profiles ?? [])
    .map((p) => ({ ...p, email: emails.get(p.id)?.email ?? "" }))
    .filter((p) => (!role || p.role === role) && (!q || `${p.full_name} ${p.email} ${p.phone ?? ""}`.toLowerCase().includes(q)))
    .slice(0, 200);
  const a = t.admin;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="users" />
      <form className="mb-6 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder={a.search} className={`${inputClass} max-w-sm py-2.5`} />
        <select name="role" defaultValue={role} className={`${inputClass} w-auto py-2.5`}>
          <option value="">{a.allRoles}</option>
          {(["owner", "carer", "vet"] as const).map((r) => <option key={r} value={r}>{t.auth.roles[r].name}</option>)}
        </select>
        <button className="rounded-xl bg-navy px-5 font-bold text-white">{t.search.apply}</button>
      </form>
      {rows.length === 0 ? (
        <Card className="text-center text-muted">{a.noResults}</Card>
      ) : (
        <ul className="divide-y divide-cream-200 overflow-hidden rounded-3xl bg-white ring-1 ring-cream-200">
          {rows.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/users/${u.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-cream/50">
                <span className="min-w-0">
                  <span className="font-bold text-navy">{u.full_name}</span>
                  {u.is_admin && <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-xs font-bold text-white">{a.adminBadge}</span>}
                  {u.suspended_at && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">{a.suspended}</span>}
                  <span className="block truncate text-sm text-muted">{u.email} · {u.phone ?? "—"}</span>
                </span>
                <span className="text-right text-xs text-muted">
                  {t.auth.roles[u.role as "owner" | "carer" | "vet"].name}
                  <br />
                  {a.joined} {new Date(u.created_at).toLocaleDateString("en-GB")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
