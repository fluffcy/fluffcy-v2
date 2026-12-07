import { cronAuthorized } from "../auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe, stripeConfigured } from "@/lib/stripe";

// Hourly: send carers their share for bookings that ended at least 24 h ago.
// Money was collected on Fluffcy's Stripe balance; this moves it to the carer's Stripe account.
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!stripeConfigured()) return Response.json({ skipped: "stripe not configured" });

  const db = createAdminClient();
  const { data: delay } = await db.rpc("setting_num", { k: "payout_delay_hours" });
  const cutoff = new Date(Date.now() - Number(delay ?? 24) * 3_600_000).toISOString();
  const { data: due } = await db
    .from("bookings")
    .select("id, payout_cents, stripe_charge_id, provider:profiles!bookings_provider_id_fkey(stripe_account_id)")
    .eq("status", "completed")
    .eq("payout_status", "pending")
    .lte("completed_at", cutoff)
    .limit(50);

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const b of due ?? []) {
    const provider = Array.isArray(b.provider) ? b.provider[0] : b.provider;
    if (!provider?.stripe_account_id || !b.stripe_charge_id) {
      results.push({ id: b.id, ok: false, error: "missing account or charge" });
      continue;
    }
    try {
      const transfer = await stripe().transfers.create(
        {
          amount: b.payout_cents,
          currency: "eur",
          destination: provider.stripe_account_id,
          source_transaction: b.stripe_charge_id,
          transfer_group: b.id,
          metadata: { booking_id: b.id },
        },
        { idempotencyKey: `payout-${b.id}` },
      );
      await db.from("bookings").update({ payout_status: "transferred", stripe_transfer_id: transfer.id }).eq("id", b.id);
      results.push({ id: b.id, ok: true });
    } catch (e) {
      results.push({ id: b.id, ok: false, error: e instanceof Error ? e.message : "error" });
    }
  }
  return Response.json({ processed: results.length, results });
}
