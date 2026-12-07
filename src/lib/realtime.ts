"use client";

import { createBrowserSupabase } from "@/lib/supabase/client";

/**
 * Listen for new messages the logged-in user is allowed to see (the database's access rules decide).
 * The live connection must carry the user's login token, otherwise it only gets anonymous (= no) rows,
 * so we load the session and hand its token to Realtime before subscribing.
 * Returns a cleanup function.
 */
export function onNewMessage(
  onInsert: (row: Record<string, unknown>) => void,
  conversationId?: string,
): () => void {
  const supabase = createBrowserSupabase();
  let channel: ReturnType<typeof supabase.channel> | null = null;
  let cancelled = false;

  (async () => {
    const { data } = await supabase.auth.getSession();
    if (cancelled || !data.session) return;
    await supabase.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = supabase
      .channel(`messages:${conversationId ?? "all"}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          ...(conversationId ? { filter: `conversation_id=eq.${conversationId}` } : {}),
        },
        (payload) => onInsert(payload.new as Record<string, unknown>),
      )
      .subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}
