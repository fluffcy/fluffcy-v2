import type Stripe from "stripe";
import { after } from "next/server";
import { stripe, stripeConfigured, confirmCheckoutSession, syncStripeAccount } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailBookingEvent } from "@/lib/email";

// Stripe calls this URL when something happens (payment completed, carer account updated).
// Every call is verified with the webhook signing secret, and each event is handled only once.
export async function POST(req: Request) {
  if (!stripeConfigured()) return new Response("Stripe not configured", { status: 503 });
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET].filter(Boolean) as string[];

  let event: Stripe.Event | null = null;
  for (const secret of secrets) {
    try {
      event = stripe().webhooks.constructEvent(body, signature ?? "", secret);
      break;
    } catch {
      /* try the next secret */
    }
  }
  if (!event) return new Response("Invalid signature", { status: 400 });

  const db = createAdminClient();
  const { error: dup } = await db.from("stripe_events").insert({ id: event.id, type: event.type });
  if (dup?.code === "23505") return Response.json({ received: true, duplicate: true });

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const s = event.data.object as Stripe.Checkout.Session;
      const { bookingId, paid } = await confirmCheckoutSession(s.id);
      if (paid && bookingId) after(() => emailBookingEvent(bookingId, "paid"));
    } else if (event.type === "account.updated") {
      const a = event.data.object as Stripe.Account;
      const { data: p } = await db.from("profiles").select("id").eq("stripe_account_id", a.id).maybeSingle();
      if (p) await syncStripeAccount(p.id, a.id);
    }
  } catch (e) {
    // Let Stripe retry later: forget we saw it.
    await db.from("stripe_events").delete().eq("id", event.id);
    console.error("[stripe webhook]", event.type, e);
    return new Response("Handler error", { status: 500 });
  }
  return Response.json({ received: true });
}
