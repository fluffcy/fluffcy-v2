"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { emailBookingEvent } from "@/lib/email";
import { stripeConfigured, syncStripeAccount } from "@/lib/stripe";
import { queueEvent } from "@/lib/tracking";

export type BookingErrorKey = "generic" | "dates" | "unavailable" | "pets" | "own" | "enquiry" | "stripe" | "notAllowed" | "payment";
export type BookingFormState = { error?: BookingErrorKey };

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function localeOf(form: FormData): Locale {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
}

/** Turn database errors into friendly messages. */
function errorKey(message = ""): BookingErrorKey {
  if (message.includes("not available") || message.includes("no longer available")) return "unavailable";
  if (message.includes("Invalid dates") || message.includes("night")) return "dates";
  if (message.includes("pet")) return "pets";
  if (message.includes("own listing")) return "own";
  if (message.includes("enquiries only")) return "enquiry";
  if (message.includes("STRIPE_NOT_CONNECTED")) return "stripe";
  if (message.includes("Not allowed") || message.includes("no longer")) return "notAllowed";
  return "generic";
}

export async function requestBooking(_prev: BookingFormState, form: FormData): Promise<BookingFormState> {
  const locale = localeOf(form);
  const parsed = z
    .object({
      listing: uuid,
      start: isoDate,
      end: isoDate,
      units: z.coerce.number().int().min(1).max(10),
      pets: z.array(uuid).min(1),
      note: z.string().max(2000),
    })
    .safeParse({
      listing: form.get("listing_id"),
      start: form.get("start"),
      end: form.get("end") || form.get("start"),
      units: form.get("units") ?? 1,
      pets: form.getAll("pets"),
      note: form.get("note") ?? "",
    });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "pets" ? "pets" : field === "start" || field === "end" ? "dates" : "generic" };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { data: bookingId, error } = await supabase.rpc("request_booking", {
    p_listing: d.listing, p_start: d.start, p_end: d.end, p_units_per_day: d.units, p_pets: d.pets, p_note: d.note,
  });
  if (error || !bookingId) return { error: errorKey(error?.message) };
  after(() => emailBookingEvent(bookingId as string, "requested"));
  await queueEvent({ name: "BookingRequested" });
  redirect(localePath(locale, `/bookings/${bookingId}`));
}

async function bookingAction(form: FormData, fn: "accept_booking" | "decline_booking" | "cancel_booking_request") {
  const locale = localeOf(form);
  const id = uuid.safeParse(form.get("booking_id"));
  if (!id.success) redirect(localePath(locale, "/bookings"));
  const back = localePath(locale, `/bookings/${id.data}`);
  const supabase = await createClient();

  const args = fn === "decline_booking" ? { bid: id.data, reason: String(form.get("reason") ?? "") } : { bid: id.data };
  let { error } = await supabase.rpc(fn, args);

  // Accepting needs a connected Stripe account; if they just finished Stripe setup, refresh their status once.
  if (error?.message.includes("STRIPE_NOT_CONNECTED") && stripeConfigured()) {
    const { data: claims } = await supabase.auth.getClaims();
    const { data: me } = await supabase.from("profiles").select("id, stripe_account_id").eq("id", claims?.claims?.sub ?? "").single();
    if (me?.stripe_account_id) {
      await syncStripeAccount(me.id, me.stripe_account_id);
      ({ error } = await supabase.rpc(fn, args));
    }
  }
  if (error) redirect(`${back}?error=${errorKey(error.message)}`);
  if (fn === "accept_booking") after(() => emailBookingEvent(id.data, "accepted"));
  if (fn === "decline_booking") after(() => emailBookingEvent(id.data, "declined"));
  redirect(back);
}

export async function acceptBooking(form: FormData) {
  await bookingAction(form, "accept_booking");
}
export async function declineBooking(form: FormData) {
  await bookingAction(form, "decline_booking");
}
export async function cancelBookingRequest(form: FormData) {
  await bookingAction(form, "cancel_booking_request");
}
