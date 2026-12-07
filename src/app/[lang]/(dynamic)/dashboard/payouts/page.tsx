import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { stripeConfigured, syncStripeAccount } from "@/lib/stripe";
import { connectStripe, openStripeDashboard } from "@/app/actions/payments";
import { Alert, Card } from "@/components/ui";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.payouts.title };
}

export default async function PayoutsPage({ searchParams }: PageProps<"/[lang]/dashboard/payouts">) {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard/payouts"));
  if (profile.role === "owner") redirect(href("/pets"));
  const sp = await searchParams;
  const p = t.payouts;
  const supabase = await createClient();
  const { data: me } = await supabase.from("profiles").select("stripe_account_id, stripe_charges_enabled, stripe_payouts_enabled").eq("id", profile.id).single();

  let ready = !!me?.stripe_charges_enabled && !!me?.stripe_payouts_enabled;
  // Back from Stripe (or not ready yet): ask Stripe for the latest status.
  if (stripeConfigured() && me?.stripe_account_id && (!ready || sp.return === "1")) {
    try {
      const s = await syncStripeAccount(profile.id, me.stripe_account_id);
      ready = s.stripe_charges_enabled && s.stripe_payouts_enabled;
    } catch (e) {
      console.error("[stripe] sync failed", e);
    }
  }
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-extrabold text-navy">{p.title}</h1>
      <Card className="space-y-5">
        <p className="text-muted">{p.intro}</p>
        {!stripeConfigured() ? (
          <Alert kind="info">{p.notConfigured}</Alert>
        ) : ready ? (
          <>
            <Alert kind="success">{p.ready}</Alert>
            <form action={openStripeDashboard}>{hidden}<button className="rounded-full border-2 border-navy px-5 py-2.5 font-bold text-navy hover:bg-cream">{p.dashboard}</button></form>
          </>
        ) : (
          <>
            {me?.stripe_account_id && <Alert kind="info">{p.pending}</Alert>}
            <form action={connectStripe}>{hidden}
              <button className="rounded-full bg-[#635BFF] px-6 py-3 font-bold text-white hover:opacity-90">{me?.stripe_account_id ? p.continue : p.connect}</button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
