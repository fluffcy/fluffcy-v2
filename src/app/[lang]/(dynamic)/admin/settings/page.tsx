import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveSettings } from "@/app/actions/admin";
import { AdminNav } from "@/components/AdminNav";
import { Alert, Card, SubmitButton, inputClass } from "@/components/ui";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.settings, robots: { index: false } };
}

const KEYS = ["service_fee_pct", "min_service_fee_eur", "commission_pct", "request_expiry_hours", "payment_expiry_hours", "payout_delay_hours"] as const;

export default async function AdminSettingsPage({ searchParams }: PageProps<"/[lang]/admin/settings">) {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/settings");
  const sp = await searchParams;
  const { data } = await createAdminClient().from("settings").select("key, value");
  const value = (k: string) => String(data?.find((r) => r.key === k)?.value ?? "");
  const a = t.admin;
  const s = a.settingsPage;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="settings" />
      {sp.done === "saved" && <div className="mb-4"><Alert kind="success">{s.saved}</Alert></div>}
      {typeof sp.error === "string" && <div className="mb-4"><Alert kind="error">{s.error}</Alert></div>}
      <Card>
        <h2 className="text-xl font-bold text-navy">{s.title}</h2>
        <p className="mt-1 text-sm text-muted">{s.intro}</p>
        <form action={saveSettings} className="mt-6 space-y-4">
          {KEYS.map((k) => (
            <label key={k} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-navy">{s[k]}</span>
              <input name={k} defaultValue={value(k)} inputMode="decimal" className={`${inputClass} w-28 py-2 text-right`} />
            </label>
          ))}
          <SubmitButton>{s.save}</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
