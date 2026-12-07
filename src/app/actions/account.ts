"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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
