"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { emailListingReviewed } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe, stripeConfigured } from "@/lib/stripe";

/** Every admin action re-checks that the caller is an admin (RLS checks again in the database). */
async function requireAdmin() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) redirect("/login");
  const { data } = await supabase.from("profiles").select("is_admin, suspended_at").eq("id", uid).single();
  if (!data?.is_admin || data.suspended_at) redirect("/");
  return { supabase, adminId: uid as string };
}

/** Record an admin action in the audit log (never blocks the action). */
async function audit(adminId: string, action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
  const { error } = await createAdminClient()
    .from("admin_audit_log")
    .insert({ admin_id: adminId, action, target_type: targetType, target_id: targetId, details });
  if (error) console.error("[audit]", error.message);
}

const id = z.string().uuid();
const euros = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim().replace(",", ".") || "0");
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};
const back = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`;

// ---------- Listings & ID documents ----------
export async function approveListing(form: FormData) {
  const { supabase, adminId } = await requireAdmin();
  const listingId = id.parse(form.get("listing_id"));
  await supabase.from("listings").update({ status: "published", rejection_reason: null }).eq("id", listingId).eq("status", "pending_review");
  await audit(adminId, "listing.approve", "listing", listingId);
  updateTag("listings"); // show it in search right away
  after(() => emailListingReviewed(listingId, true));
  redirect(`/admin/listings?done=approved`);
}

export async function rejectListing(form: FormData) {
  const { supabase, adminId } = await requireAdmin();
  const listingId = id.parse(form.get("listing_id"));
  const reason = z.string().trim().min(3).max(1000).parse(form.get("reason"));
  await supabase.from("listings").update({ status: "rejected", rejection_reason: reason }).eq("id", listingId);
  await audit(adminId, "listing.reject", "listing", listingId, { reason });
  updateTag("listings");
  after(() => emailListingReviewed(listingId, false, reason));
  redirect(`/admin/listings?done=rejected`);
}

export async function setIdDocumentStatus(form: FormData) {
  const { supabase, adminId } = await requireAdmin();
  const docId = id.parse(form.get("doc_id"));
  const status = z.enum(["verified", "rejected"]).parse(form.get("status"));
  await supabase.from("id_documents").update({ status, reviewed_by: adminId, reviewed_at: new Date().toISOString() }).eq("id", docId);
  await audit(adminId, `id_document.${status}`, "id_document", docId);
  const to = String(form.get("back") ?? "/admin/id-documents");
  redirect(to.startsWith("/admin") ? to : "/admin/id-documents");
}

// ---------- Users ----------
export async function setUserSuspended(form: FormData) {
  const { adminId } = await requireAdmin();
  const userId = id.parse(form.get("user_id"));
  const suspend = form.get("suspend") === "1";
  const page = `/admin/users/${userId}`;
  if (userId === adminId) redirect(back(page, { error: "self" }));
  const db = createAdminClient();

  await db.from("profiles").update({ suspended_at: suspend ? new Date().toISOString() : null }).eq("id", userId);
  // Block / allow logging in.
  await db.auth.admin.updateUserById(userId, { ban_duration: suspend ? "876000h" : "none" });
  if (suspend) {
    // Hide their live listings from search (they can be made live again later).
    await db.from("listings").update({ status: "closed" }).eq("provider_id", userId).eq("status", "published");
    updateTag("listings");
  }
  await audit(adminId, suspend ? "user.suspend" : "user.unsuspend", "user", userId);
  redirect(back(page, { done: suspend ? "suspended" : "unsuspended" }));
}

export async function setUserAdmin(form: FormData) {
  const { adminId } = await requireAdmin();
  const userId = id.parse(form.get("user_id"));
  const makeAdmin = form.get("admin") === "1";
  const page = `/admin/users/${userId}`;
  if (userId === adminId) redirect(back(page, { error: "self" })); // never lock yourself out
  await createAdminClient().from("profiles").update({ is_admin: makeAdmin }).eq("id", userId);
  await audit(adminId, makeAdmin ? "user.make_admin" : "user.remove_admin", "user", userId);
  redirect(back(page, { done: "saved" }));
}

// ---------- Bookings: cancel, refund, payouts ----------
async function loadBooking(bookingId: string) {
  const { data } = await createAdminClient()
    .from("bookings")
    .select("id, status, total_cents, payout_cents, stripe_payment_intent_id, stripe_charge_id, stripe_transfer_id, payout_status, provider:profiles!bookings_provider_id_fkey(stripe_account_id)")
    .eq("id", bookingId)
    .single();
  return data;
}

async function note(bookingId: string, event: string) {
  await createAdminClient().rpc("booking_note", { bid: bookingId, event });
}

/** Cancel a booking that hasn't been paid yet (requested / accepted). */
export async function adminCancelBooking(form: FormData) {
  const { adminId } = await requireAdmin();
  const bookingId = id.parse(form.get("booking_id"));
  const page = `/admin/bookings/${bookingId}`;
  const b = await loadBooking(bookingId);
  if (!b || !["requested", "accepted"].includes(b.status)) redirect(back(page, { error: "state" }));
  await createAdminClient()
    .from("bookings")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: adminId })
    .eq("id", bookingId);
  await note(bookingId, "cancelled");
  await audit(adminId, "booking.cancel", "booking", bookingId, { previous: b.status });
  redirect(back(page, { done: "cancelled" }));
}

/**
 * Refund a paid booking (full or partial) and optionally take money back from the carer.
 * - Owner refund goes back to their card via Stripe.
 * - Carer deduction: if already paid out, the Stripe transfer is (partly) reversed;
 *   if not paid out yet, their upcoming payout is reduced.
 */
export async function adminRefundBooking(form: FormData) {
  const { adminId } = await requireAdmin();
  const bookingId = id.parse(form.get("booking_id"));
  const page = `/admin/bookings/${bookingId}`;
  if (!stripeConfigured()) redirect(back(page, { error: "stripe" }));
  const db = createAdminClient();
  const b = await loadBooking(bookingId);
  if (!b || !["paid", "completed"].includes(b.status) || !b.stripe_payment_intent_id) redirect(back(page, { error: "state" }));

  const { data: past } = await db.from("refunds").select("amount_cents, carer_deduction_cents").eq("booking_id", bookingId);
  const refundedSoFar = (past ?? []).reduce((s, r) => s + r.amount_cents, 0);
  const refundable = b.total_cents - refundedSoFar;
  const amount = euros(form.get("amount"));
  const deduction = euros(form.get("carer_deduction"));
  const cancel = form.get("cancel") === "on";
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000);
  const maxDeduction = b.payout_cents; // what the carer has received / will receive
  if (!Number.isFinite(amount) || !Number.isFinite(deduction) || amount > refundable || deduction > maxDeduction || amount + deduction === 0) {
    redirect(back(page, { error: "amount" }));
  }

  let refundId: string | null = null;
  let reversalId: string | null = null;
  try {
    if (amount > 0) {
      const r = await stripe().refunds.create(
        { payment_intent: b.stripe_payment_intent_id, amount, metadata: { booking_id: bookingId, reason } },
        { idempotencyKey: `refund-${bookingId}-${refundedSoFar}-${amount}` },
      );
      refundId = r.id;
    }
    if (deduction > 0 && b.payout_status === "transferred" && b.stripe_transfer_id) {
      const rev = await stripe().transfers.createReversal(
        b.stripe_transfer_id,
        { amount: deduction, metadata: { booking_id: bookingId } },
        { idempotencyKey: `reversal-${bookingId}-${refundedSoFar}-${deduction}` },
      );
      reversalId = rev.id;
    }
  } catch (e) {
    console.error("[admin refund]", e);
    redirect(back(page, { error: "stripeCall" }));
  }

  await db.from("refunds").insert({
    booking_id: bookingId, amount_cents: amount, carer_deduction_cents: deduction, reason: reason || null,
    stripe_refund_id: refundId, stripe_reversal_id: reversalId, created_by: adminId,
  });

  // Update the booking: remaining payout, status.
  const newPayout = b.payout_cents - deduction;
  const fullyRefunded = refundedSoFar + amount >= b.total_cents;
  const update: Record<string, unknown> = { payout_cents: newPayout };
  if (b.payout_status !== "transferred" && newPayout <= 0) update.payout_status = "reversed"; // nothing left to pay out
  if (b.payout_status === "transferred" && newPayout <= 0) update.payout_status = "reversed";
  if (fullyRefunded) update.status = "refunded";
  else if (cancel) Object.assign(update, { status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: adminId });
  await db.from("bookings").update(update).eq("id", bookingId);

  await note(bookingId, fullyRefunded ? "refunded" : cancel ? "cancelled" : "refunded");
  await audit(adminId, "booking.refund", "booking", bookingId, { amount_cents: amount, carer_deduction_cents: deduction, cancel, reason, refundId, reversalId });
  redirect(back(page, { done: "refunded" }));
}

/** Pause or resume the automatic payout for one booking. */
export async function adminSetPayoutHold(form: FormData) {
  const { adminId } = await requireAdmin();
  const bookingId = id.parse(form.get("booking_id"));
  const hold = form.get("hold") === "1";
  const page = `/admin/bookings/${bookingId}`;
  const db = createAdminClient();
  await db.from("bookings").update({ payout_status: hold ? "held" : "pending" }).eq("id", bookingId).eq("payout_status", hold ? "pending" : "held");
  await audit(adminId, hold ? "payout.hold" : "payout.release", "booking", bookingId);
  redirect(back(page, { done: hold ? "held" : "released" }));
}

/** Pay the carer right now (e.g. after a cancellation where the carer should still get part of the money). */
export async function adminPayCarerNow(form: FormData) {
  const { adminId } = await requireAdmin();
  const bookingId = id.parse(form.get("booking_id"));
  const page = `/admin/bookings/${bookingId}`;
  if (!stripeConfigured()) redirect(back(page, { error: "stripe" }));
  const b = await loadBooking(bookingId);
  const provider = b ? (Array.isArray(b.provider) ? b.provider[0] : b.provider) : null;
  if (!b || ["transferred", "reversed"].includes(b.payout_status) || !b.stripe_charge_id || !provider?.stripe_account_id || b.payout_cents <= 0) {
    redirect(back(page, { error: "state" }));
  }
  try {
    const t = await stripe().transfers.create(
      { amount: b.payout_cents, currency: "eur", destination: provider.stripe_account_id, source_transaction: b.stripe_charge_id, transfer_group: b.id, metadata: { booking_id: b.id, manual: "1" } },
      { idempotencyKey: `payout-${b.id}` },
    );
    await createAdminClient().from("bookings").update({ payout_status: "transferred", stripe_transfer_id: t.id }).eq("id", bookingId);
    await audit(adminId, "payout.manual", "booking", bookingId, { amount_cents: b.payout_cents, transfer: t.id });
  } catch (e) {
    console.error("[admin payout]", e);
    redirect(back(page, { error: "stripeCall" }));
  }
  redirect(back(page, { done: "paidOut" }));
}

// ---------- Settings ----------
const SETTING_RULES: Record<string, [number, number]> = {
  service_fee_pct: [0, 30],
  min_service_fee_eur: [0, 20],
  commission_pct: [0, 50],
  request_expiry_hours: [1, 336],
  payment_expiry_hours: [1, 336],
  payout_delay_hours: [0, 720],
};

export async function saveSettings(form: FormData) {
  const { adminId } = await requireAdmin();
  const db = createAdminClient();
  const changes: Record<string, number> = {};
  for (const [key, [min, max]] of Object.entries(SETTING_RULES)) {
    const n = Number(String(form.get(key) ?? "").replace(",", "."));
    if (!Number.isFinite(n) || n < min || n > max) redirect(back("/admin/settings", { error: key }));
    changes[key] = Math.round(n * 100) / 100;
  }
  for (const [key, value] of Object.entries(changes)) {
    await db.from("settings").update({ value, updated_at: new Date().toISOString() }).eq("key", key);
  }
  await audit(adminId, "settings.update", "settings", "all", changes);
  redirect(back("/admin/settings", { done: "saved" }));
}
