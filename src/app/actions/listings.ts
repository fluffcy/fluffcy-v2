"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { SERVICE_TYPES } from "@/lib/services";
import { MAX_PHOTOS, inCyprus, listingChecklist, roundForPublic } from "@/lib/listings";
import { queueEvent } from "@/lib/tracking";
import { ANIMALS, EXPERIENCE, MIN_ANSWER } from "@/lib/questionnaire";
import { questionnaireDone } from "@/lib/questionnaire.server";

export type ListingErrorKey = "generic" | "incomplete" | "invalid" | "outsideCyprus" | "notAllowed" | "questionnaire";
export type ListingFormState = { ok?: boolean; error?: ListingErrorKey };

const uuid = z.string().uuid();

/** Search results are cached; refresh them when something visible in search changes. */
function refreshSearch() {
  updateTag("listings");
}

function localeOf(form: FormData): Locale {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
}

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId };
}

/** Load a listing the current user owns (RLS also hides other people's drafts). */
async function ownListing(listingId: string) {
  const { supabase, userId } = await session();
  if (!uuid.safeParse(listingId).success) return null;
  const { data } = await supabase
    .from("listings")
    .select("id, provider_id, status, title, description, price_cents, lat_public, default_weekdays")
    .eq("id", listingId)
    .maybeSingle();
  if (!data || data.provider_id !== userId) return null;
  return { supabase, userId, listing: data };
}

// ---------- Create ----------
export async function createListing(_prev: ListingFormState, form: FormData): Promise<ListingFormState> {
  const locale = localeOf(form);
  const parsed = z
    .object({
      service_type: z.enum(SERVICE_TYPES.map((s) => s.code) as [string, ...string[]]),
      title: z.string().trim().min(5).max(80),
    })
    .safeParse({ service_type: form.get("service_type"), title: form.get("title") });
  if (!parsed.success) return { error: "invalid" };

  const { supabase, userId } = await session();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();
  const audience = SERVICE_TYPES.find((s) => s.code === parsed.data.service_type)!.audience;
  if (!profile || profile.role !== audience) return { error: "notAllowed" };

  const { data, error } = await supabase
    .from("listings")
    .insert({ provider_id: userId, service_type: parsed.data.service_type, title: parsed.data.title })
    .select("id")
    .single();
  if (error || !data) return { error: "generic" };
  await queueEvent({ name: "ListingStarted", params: { service: parsed.data.service_type } });
  redirect(localePath(locale, `/dashboard/listings/${data.id}?step=details`));
}

// ---------- Details ----------
const detailsSchema = z.object({
  title: z.string().trim().min(5).max(80),
  description: z.string().trim().max(5000),
  qualifications: z.string().trim().max(2000),
  price: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Math.round(Number(v.replace(",", ".")) * 100)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 100 && v <= 1_000_000)),
  booking_mode: z.enum(["request_and_pay", "enquiry_only"]).optional(),
  has_own_pets: z.enum(["yes", "no"]).optional(),
});

export async function saveDetails(_prev: ListingFormState, form: FormData): Promise<ListingFormState> {
  const own = await ownListing(String(form.get("listing_id") ?? ""));
  if (!own) return { error: "generic" };
  if (own.listing.status === "pending_review") return { error: "generic" };

  const parsed = detailsSchema.safeParse({
    title: form.get("title") ?? "",
    description: form.get("description") ?? "",
    qualifications: form.get("qualifications") ?? "",
    price: form.get("price") ?? "",
    booking_mode: form.get("booking_mode") ?? undefined,
    has_own_pets: form.get("has_own_pets") ?? undefined,
  });
  if (!parsed.success) return { error: "invalid" };
  const { price, has_own_pets, ...rest } = parsed.data;

  const { error } = await own.supabase
    .from("listings")
    .update({ ...rest, price_cents: price })
    .eq("id", own.listing.id);
  if (error) return { error: error.message.includes("Enquiry-only") ? "notAllowed" : "generic" };
  // It's about the person, so one answer covers all of their listings.
  if (has_own_pets) {
    const { error: petsError } = await own.supabase.from("listings").update({ has_own_pets: has_own_pets === "yes" }).eq("provider_id", own.userId);
    if (petsError) return { error: "generic" };
  }
  refreshSearch();
  return { ok: true };
}

// ---------- Photos (files are uploaded from the browser straight to Storage, then recorded here) ----------
export async function addPhoto(listingId: string, storagePath: string): Promise<ListingFormState> {
  const own = await ownListing(listingId);
  if (!own || !storagePath.startsWith(`${own.userId}/${listingId}/`)) return { error: "generic" };
  const { count } = await own.supabase
    .from("listing_photos")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", listingId);
  if ((count ?? 0) >= MAX_PHOTOS) {
    await own.supabase.storage.from("listing-photos").remove([storagePath]);
    return { error: "invalid" };
  }
  const { error } = await own.supabase
    .from("listing_photos")
    .insert({ listing_id: listingId, storage_path: storagePath, position: count ?? 0 });
  if (!error) refreshSearch();
  return error ? { error: "generic" } : { ok: true };
}

export async function removePhoto(listingId: string, photoId: string): Promise<ListingFormState> {
  const own = await ownListing(listingId);
  if (!own) return { error: "generic" };
  const { data: photo } = await own.supabase
    .from("listing_photos")
    .select("id, storage_path")
    .eq("id", photoId)
    .eq("listing_id", listingId)
    .maybeSingle();
  if (!photo) return { error: "generic" };
  await own.supabase.storage.from("listing-photos").remove([photo.storage_path]);
  await own.supabase.from("listing_photos").delete().eq("id", photo.id);
  refreshSearch();
  return { ok: true };
}

export async function makeCoverPhoto(listingId: string, photoId: string): Promise<ListingFormState> {
  const own = await ownListing(listingId);
  if (!own) return { error: "generic" };
  const { data: photos } = await own.supabase
    .from("listing_photos")
    .select("id")
    .eq("listing_id", listingId)
    .order("position");
  if (!photos?.some((p) => p.id === photoId)) return { error: "generic" };
  const ordered = [photoId, ...photos.map((p) => p.id).filter((id) => id !== photoId)];
  await Promise.all(
    ordered.map((id, position) => own.supabase.from("listing_photos").update({ position }).eq("id", id)),
  );
  refreshSearch();
  return { ok: true };
}

// ---------- Location ----------
const locationSchema = z.object({
  address: z.string().trim().max(300),
  area: z.string().trim().min(2).max(80),
  lat: z.number(),
  lng: z.number(),
});

export async function saveLocation(
  listingId: string,
  input: { address: string; area: string; lat: number; lng: number },
): Promise<ListingFormState> {
  const own = await ownListing(listingId);
  if (!own) return { error: "generic" };
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const { address, area, lat, lng } = parsed.data;
  if (!inCyprus(lat, lng)) return { error: "outsideCyprus" };

  const { error: e1 } = await own.supabase
    .from("listing_private")
    .upsert({ listing_id: listingId, address, lat, lng, updated_at: new Date().toISOString() });
  const { error: e2 } = await own.supabase
    .from("listings")
    .update({ area, lat_public: roundForPublic(lat), lng_public: roundForPublic(lng) })
    .eq("id", listingId);
  refreshSearch();
  return e1 || e2 ? { error: "generic" } : { ok: true };
}

// ---------- Availability ----------
const availabilitySchema = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  capacity: z.number().int().min(1).max(20),
  // date → "open" | "blocked" | null (null = back to the weekly default)
  changes: z
    .array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(["open", "blocked"]).nullable() }))
    .max(800),
});

export async function saveAvailability(
  listingId: string,
  input: z.input<typeof availabilitySchema>,
): Promise<ListingFormState> {
  const own = await ownListing(listingId);
  if (!own) return { error: "generic" };
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const { weekdays, capacity, changes } = parsed.data;

  const { error } = await own.supabase
    .from("listings")
    .update({ default_weekdays: [...new Set(weekdays)].sort(), daily_capacity: capacity })
    .eq("id", listingId);
  if (error) return { error: "generic" };

  const upserts = changes.filter((c) => c.status).map((c) => ({ listing_id: listingId, date: c.date, status: c.status! }));
  const resets = changes.filter((c) => !c.status).map((c) => c.date);
  if (upserts.length) await own.supabase.from("listing_availability").upsert(upserts);
  if (resets.length) await own.supabase.from("listing_availability").delete().eq("listing_id", listingId).in("date", resets);
  return { ok: true };
}

// ---------- Pet care questionnaire ----------
const questionnaireSchema = z.object({
  experience: z.enum(EXPERIENCE),
  animals: z.array(z.enum(ANIMALS)).min(1),
  ownPets: z.string().trim().max(1000),
  emergency: z.string().trim().min(MIN_ANSWER).max(2000),
  difficult: z.string().trim().min(MIN_ANSWER).max(2000),
  firstAid: z.string().trim().max(1000),
  agree: z.literal("on").transform(() => true as const),
});

export async function saveQuestionnaire(_prev: ListingFormState, form: FormData): Promise<ListingFormState> {
  const parsed = questionnaireSchema.safeParse({
    experience: form.get("experience"),
    animals: form.getAll("animals"),
    ownPets: form.get("ownPets") ?? "",
    emergency: form.get("emergency") ?? "",
    difficult: form.get("difficult") ?? "",
    firstAid: form.get("firstAid") ?? "",
    agree: form.get("agree"),
  });
  if (!parsed.success) return { error: "questionnaire" };
  const { supabase, userId } = await session();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();
  if (profile?.role !== "carer") return { error: "notAllowed" };
  const { error } = await supabase.from("carer_questionnaires").upsert({ user_id: userId, answers: parsed.data });
  return error ? { error: "generic" } : { ok: true };
}

// ---------- ID document ----------
export async function recordIdDocument(storagePath: string): Promise<ListingFormState> {
  const { supabase, userId } = await session();
  if (!storagePath.startsWith(`${userId}/`)) return { error: "generic" };
  const { error } = await supabase.from("id_documents").insert({ user_id: userId, storage_path: storagePath });
  return error ? { error: "generic" } : { ok: true };
}

// ---------- Status changes ----------
export async function submitForReview(_prev: ListingFormState, form: FormData): Promise<ListingFormState> {
  const own = await ownListing(String(form.get("listing_id") ?? ""));
  if (!own) return { error: "generic" };
  const { listing, supabase, userId } = own;

  const [{ count: photos }, { data: idDoc }, quiz] = await Promise.all([
    supabase.from("listing_photos").select("id", { count: "exact", head: true }).eq("listing_id", listing.id),
    supabase.from("id_documents").select("id").eq("user_id", userId).neq("status", "rejected").limit(1).maybeSingle(),
    questionnaireDone(supabase, userId),
  ]);
  const checklist = listingChecklist(listing, photos ?? 0, !!idDoc, quiz);
  if (!Object.values(checklist).every(Boolean)) return { error: "incomplete" };

  const { error } = await supabase.from("listings").update({ status: "pending_review" }).eq("id", listing.id);
  if (error) return { error: "generic" };
  await queueEvent({ name: "SubmitApplication" });
  return { ok: true };
}

async function setStatus(form: FormData, from: string[], to: string) {
  const own = await ownListing(String(form.get("listing_id") ?? ""));
  if (own && from.includes(own.listing.status)) {
    await own.supabase.from("listings").update({ status: to }).eq("id", own.listing.id);
    refreshSearch();
  }
  redirect(localePath(localeOf(form), `/dashboard/listings/${form.get("listing_id")}?step=verify`));
}

export async function withdrawListing(form: FormData) {
  await setStatus(form, ["pending_review"], "draft");
}
export async function pauseListing(form: FormData) {
  await setStatus(form, ["published"], "closed");
}
export async function resumeListing(form: FormData) {
  await setStatus(form, ["closed"], "published");
}

export async function deleteListing(form: FormData) {
  const own = await ownListing(String(form.get("listing_id") ?? ""));
  if (own && ["draft", "rejected"].includes(own.listing.status)) {
    const { data: photos } = await own.supabase.from("listing_photos").select("storage_path").eq("listing_id", own.listing.id);
    if (photos?.length) await own.supabase.storage.from("listing-photos").remove(photos.map((p) => p.storage_path));
    await own.supabase.from("listings").delete().eq("id", own.listing.id);
  }
  redirect(localePath(localeOf(form), "/dashboard"));
}
