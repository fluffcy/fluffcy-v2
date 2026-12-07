import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

/** True once the Stripe secret key has been added (.env.local / Render). */
export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;

let client: Stripe | null = null;
export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * Read a carer's Stripe account and store whether it can take payments / receive payouts.
 * Uses the server key because users can't change these columns themselves.
 */
export async function syncStripeAccount(userId: string, accountId: string) {
  const account = await stripe().accounts.retrieve(accountId);
  const ready = {
    stripe_charges_enabled: !!account.charges_enabled,
    stripe_payouts_enabled: !!account.payouts_enabled && account.capabilities?.transfers === "active",
  };
  await createAdminClient().from("profiles").update(ready).eq("id", userId).eq("stripe_account_id", accountId);
  return { ...ready, detailsSubmitted: !!account.details_submitted };
}

/** Mark a booking paid after Stripe confirms (from the webhook or the success page). Safe to call twice. */
export async function confirmCheckoutSession(sessionId: string) {
  const s = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] });
  const bookingId = s.metadata?.booking_id;
  if (!bookingId || s.payment_status !== "paid") return { bookingId, paid: false };
  const pi = s.payment_intent as Stripe.PaymentIntent | null;
  const charge = typeof pi?.latest_charge === "string" ? pi.latest_charge : (pi?.latest_charge?.id ?? null);
  const { data } = await createAdminClient().rpc("mark_booking_paid", {
    bid: bookingId,
    p_session: s.id,
    p_intent: pi?.id ?? null,
    p_charge: charge,
  });
  return { bookingId, paid: data === true };
}
