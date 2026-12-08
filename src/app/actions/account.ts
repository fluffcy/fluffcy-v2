"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeBrevoContact } from "@/lib/email";
import { defaultLocale, isLocale, localePath } from "@/i18n/config";
import type { FormState } from "./types";

async function requireUserId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");
  return { supabase, id };
}

const localeOf = (form: FormData) => {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
};

// ---------- Profile ----------
const profileSchema = z.object({
  full_name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(6).max(30),
});

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { full_name: String(form.get("full_name") ?? ""), phone: String(form.get("phone") ?? "") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { error: "required", values };
  const { supabase, id } = await requireUserId();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", id);
  if (error) return { error: "generic", values };
  return { ok: true, values: parsed.data };
}

// ---------- Pets ----------
const currentYear = () => new Date().getFullYear();
const petSchema = z.object({
  name: z.string().trim().min(1).max(60),
  species: z.enum(["dog", "cat", "bird", "rabbit", "other"]),
  breed: z.string().trim().max(80).transform((v) => v || null),
  birth_year: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1980 && v <= currentYear())),
  size: z
    .enum(["", "small", "medium", "large"])
    .transform((v) => (v === "" ? null : v)),
  notes: z.string().trim().max(2000).transform((v) => v || null),
});

function petValues(form: FormData) {
  return {
    name: String(form.get("name") ?? ""),
    species: String(form.get("species") ?? ""),
    breed: String(form.get("breed") ?? ""),
    birth_year: String(form.get("birth_year") ?? ""),
    size: String(form.get("size") ?? ""),
    notes: String(form.get("notes") ?? ""),
  };
}

export async function savePet(_prev: FormState, form: FormData): Promise<FormState> {
  const values = petValues(form);
  const parsed = petSchema.safeParse(values);
  if (!parsed.success) return { error: "required", values };
  const { supabase, id } = await requireUserId();
  const petId = String(form.get("pet_id") ?? "");

  // RLS guarantees users can only touch their own pets.
  const { error } = petId
    ? await supabase.from("pets").update(parsed.data).eq("id", petId)
    : await supabase.from("pets").insert({ ...parsed.data, owner_id: id });
  if (error) return { error: "generic", values };

  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : localePath(localeOf(form), "/pets"));
}

export async function deletePet(form: FormData) {
  const { supabase } = await requireUserId();
  await supabase.from("pets").delete().eq("id", String(form.get("pet_id") ?? ""));
  redirect(localePath(localeOf(form), "/pets"));
}

// ---------- Delete account ----------
// No booking history → everything is deleted. With bookings (financial records we must keep),
// the account is anonymised instead: personal data, pets, ID documents, photos and addresses are
// removed, listings closed, login disabled. Blocked while a booking or payout is still open.
export type DeleteAccountState = { error?: "confirm" | "activeBookings" | "admin" | "generic" };

export async function deleteAccount(_prev: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  if (form.get("confirm") !== "on") return { error: "confirm" };
  const locale = localeOf(form);
  const { supabase, id } = await requireUserId();
  const db = createAdminClient();

  const { data: profile } = await db.from("profiles").select("is_admin").eq("id", id).single();
  if (!profile) return { error: "generic" };
  if (profile.is_admin) return { error: "admin" };

  const { data: bookings } = await db
    .from("bookings")
    .select("status, payout_status")
    .or(`owner_id.eq.${id},provider_id.eq.${id}`);
  const open = (bookings ?? []).some(
    (b) => ["requested", "accepted", "paid"].includes(b.status) || (b.status === "completed" && ["pending", "held"].includes(b.payout_status)),
  );
  if (open) return { error: "activeBookings" };

  const { data: user } = await db.auth.admin.getUserById(id);
  const email = user.user?.email ?? null;

  // Files first: they aren't removed by the database cascade.
  const { data: listings } = await db.from("listings").select("id").eq("provider_id", id);
  const listingIds = (listings ?? []).map((l) => l.id);
  const [{ data: photos }, { data: docs }] = await Promise.all([
    listingIds.length ? db.from("listing_photos").select("storage_path").in("listing_id", listingIds) : Promise.resolve({ data: [] }),
    db.from("id_documents").select("storage_path").eq("user_id", id),
  ]);
  if (photos?.length) await db.storage.from("listing-photos").remove(photos.map((p) => p.storage_path));
  if (docs?.length) await db.storage.from("id-documents").remove(docs.map((d) => d.storage_path));

  if (!bookings?.length) {
    const { error } = await db.auth.admin.deleteUser(id); // cascades to profile, pets, listings, messages…
    if (error) return { error: "generic" };
  } else {
    const steps = await Promise.all([
      db.from("pets").delete().eq("owner_id", id),
      db.from("id_documents").delete().eq("user_id", id),
      listingIds.length ? db.from("listing_photos").delete().in("listing_id", listingIds) : Promise.resolve({ error: null }),
      listingIds.length ? db.from("listing_private").delete().in("listing_id", listingIds) : Promise.resolve({ error: null }),
      listingIds.length ? db.from("listings").update({ status: "closed", description: "", qualifications: "" }).in("id", listingIds) : Promise.resolve({ error: null }),
      db.from("profiles").update({ full_name: "Deleted user", phone: null, avatar_path: null, suspended_at: new Date().toISOString() }).eq("id", id),
    ]);
    if (steps.some((s) => s.error)) return { error: "generic" };
    const { error } = await db.auth.admin.updateUserById(id, {
      email: `deleted-${id}@deleted.fluffcy.invalid`,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: {},
      ban_duration: "876000h",
    });
    if (error) return { error: "generic" };
  }

  if (email) after(() => removeBrevoContact(email));
  updateTag("listings");
  await supabase.auth.signOut();
  redirect(`${localePath(locale, "/")}?deleted=1`);
}
