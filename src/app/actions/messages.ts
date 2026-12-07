"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";

export type MessageErrorKey = "generic" | "tooMany" | "unavailable" | "ownListing";
export type ChatMessage = { id: string; sender_id: string | null; body: string; kind: "text" | "system"; created_at: string };

const uuid = z.string().uuid();

function localeOf(form: FormData): Locale {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
}

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}

/** "Message {name}" on a listing: open the existing conversation or start a new one. */
export async function startConversation(form: FormData) {
  const locale = localeOf(form);
  const listingId = uuid.safeParse(form.get("listing_id"));
  if (!listingId.success) redirect(localePath(locale, "/search"));
  const back = localePath(locale, `/listings/${listingId.data}`);

  const { supabase, userId } = await session();
  if (!userId) redirect(`${localePath(locale, "/login")}?next=${encodeURIComponent(back)}`);

  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("listing_id", listingId.data)
    .eq("owner_id", userId)
    .maybeSingle();
  if (existing) redirect(localePath(locale, `/inbox/${existing.id}`));

  const { data, error } = await supabase
    .from("conversations")
    .insert({ listing_id: listingId.data, owner_id: userId, provider_id: userId /* replaced by the database */ })
    .select("id")
    .single();
  if (error || !data) redirect(`${back}?msg=${error?.message.includes("owner_id <> provider_id") || error?.code === "23514" ? "own" : "unavailable"}`);
  redirect(localePath(locale, `/inbox/${data.id}`));
}

export async function sendMessage(
  conversationId: string,
  body: string,
): Promise<{ ok: true; message: ChatMessage } | { ok: false; error: MessageErrorKey }> {
  const text = body.trim();
  if (!uuid.safeParse(conversationId).success || text.length < 1 || text.length > 2000) return { ok: false, error: "generic" };
  const { supabase, userId } = await session();
  if (!userId) return { ok: false, error: "generic" };

  const { data, error } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, sender_id: userId, body: text })
    .select("id, sender_id, body, kind, created_at")
    .single();
  if (error || !data) return { ok: false, error: error?.message.includes("Too many") ? "tooMany" : "generic" };
  return { ok: true, message: data as ChatMessage };
}

/** Mark a conversation as read up to now (clears its unread badge). */
export async function markRead(conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return;
  const { supabase, userId } = await session();
  if (!userId) return;
  await supabase
    .from("conversation_reads")
    .upsert({ conversation_id: conversationId, user_id: userId, last_read_at: new Date().toISOString() });
}

/** Current unread total — used by the header badge to refresh itself. */
export async function getUnreadTotal(): Promise<number> {
  const { supabase, userId } = await session();
  if (!userId) return 0;
  const { data } = await supabase.rpc("unread_total");
  return typeof data === "number" ? data : 0;
}
