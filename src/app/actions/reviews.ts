"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ReviewFormState = { ok?: boolean; error?: "generic" | "rating" | "already" | "closed" };

export async function submitReview(_prev: ReviewFormState, form: FormData): Promise<ReviewFormState> {
  const parsed = z
    .object({ booking: z.string().uuid(), rating: z.coerce.number().int().min(1).max(5), body: z.string().max(2000) })
    .safeParse({ booking: form.get("booking_id"), rating: form.get("rating"), body: form.get("body") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "rating" ? "rating" : "generic" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", {
    bid: parsed.data.booking,
    p_rating: parsed.data.rating,
    p_body: parsed.data.body,
  });
  if (error) {
    const m = error.message;
    return { error: m.includes("Already") ? "already" : m.includes("period") ? "closed" : "generic" };
  }
  updateTag("listings"); // star ratings in search
  return { ok: true };
}
