"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { siteUrl, stripe, stripeConfigured } from "@/lib/stripe";
import { formatRange } from "@/lib/bookings";

function localeOf(form: FormData): Locale {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
}

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, stripe_account_id")
    .eq("id", uid)
    .single();
  if (!profile) redirect("/login");
  return { supabase, profile, email: String(data.claims.email ?? "") };
}

/** Carer/vet: start (or continue) Stripe Express onboarding. */
export async function connectStripe(form: FormData) {
  const locale = localeOf(form);
  const page = `${siteUrl()}${localePath(locale, "/dashboard/payouts")}`;
  if (!stripeConfigured()) redirect(`${page}?error=config`);
  const { profile, email } = await me();
  if (profile.role === "owner") redirect(localePath(locale, "/pets"));

  let accountId = profile.stripe_account_id;
  if (!accountId) {
    const account = await stripe().accounts.create({
      type: "express",
      country: "CY",
      email,
      business_type: "individual",
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      // A description is enough (carers usually have no website); Stripe rejects localhost URLs anyway.
      business_profile: { product_description: "Pet care services booked through Fluffcy (fluffcy.com)", mcc: "7299" },
      metadata: { fluffcy_user_id: profile.id },
    });
    accountId = account.id;
    // Users can't write this column themselves — the server key does it.
    await createAdminClient().from("profiles").update({ stripe_account_id: accountId }).eq("id", profile.id);
  }
  const link = await stripe().accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${page}?refresh=1`,
    return_url: `${page}?return=1`,
  });
  redirect(link.url);
}

/** Carer/vet: open their Stripe Express dashboard (payout history, bank details). */
export async function openStripeDashboard(form: FormData) {
  const locale = localeOf(form);
  const { profile } = await me();
  if (!stripeConfigured() || !profile.stripe_account_id) redirect(localePath(locale, "/dashboard/payouts"));
  const link = await stripe().accounts.createLoginLink(profile.stripe_account_id);
  redirect(link.url);
}

/** Owner: pay an accepted booking with Stripe Checkout. */
export async function payBooking(form: FormData) {
  const locale = localeOf(form);
  const id = z.string().uuid().safeParse(form.get("booking_id"));
  if (!id.success) redirect(localePath(locale, "/bookings"));
  const back = `${siteUrl()}${localePath(locale, `/bookings/${id.data}`)}`;
  if (!stripeConfigured()) redirect(`${back}?error=payment`);

  const { supabase, profile, email } = await me();
  const { data: b } = await supabase
    .from("bookings")
    .select("id, owner_id, status, start_date, end_date, quantity, subtotal_cents, service_fee_pct, service_fee_cents, total_cents, expires_at, listing:listings(title)")
    .eq("id", id.data)
    .single();
  if (!b || b.owner_id !== profile.id || b.status !== "accepted") redirect(`${back}?error=notAllowed`);
  const title = (Array.isArray(b.listing) ? b.listing[0] : b.listing)?.title ?? "Pet care";

  // Checkout links must live 30 min – 24 h; never longer than the payment deadline.
  const deadline = b.expires_at ? Date.parse(b.expires_at) : Date.now() + 86_400_000;
  const expiresAt = Math.floor(Math.max(Date.now() + 31 * 60_000, Math.min(deadline, Date.now() + 23.5 * 3_600_000)) / 1000);

  let url: string | null = null;
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      adaptive_pricing: { enabled: false }, // always charge in EUR — no currency conversion fee for owners
      customer_email: email || undefined,
      locale: "auto", // Stripe follows the browser language (Greek/Russian supported)
      line_items: [
        { quantity: 1, price_data: { currency: "eur", unit_amount: b.subtotal_cents, product_data: { name: title, description: formatRange(b.start_date, b.end_date) } } },
        { quantity: 1, price_data: { currency: "eur", unit_amount: b.service_fee_cents, product_data: { name: b.service_fee_cents > Math.round((b.subtotal_cents * Number(b.service_fee_pct)) / 100) ? "Fluffcy service fee (minimum)" : `Fluffcy service fee (${Number(b.service_fee_pct)}%)` } } },
      ],
      payment_intent_data: { transfer_group: b.id, metadata: { booking_id: b.id }, description: `Fluffcy booking ${b.id}` },
      metadata: { booking_id: b.id },
      expires_at: expiresAt,
      success_url: `${back}?paid=1&session={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
    });
    url = session.url;
  } catch (e) {
    console.error("[stripe] checkout failed", e);
  }
  redirect(url ?? `${back}?error=payment`);
}
