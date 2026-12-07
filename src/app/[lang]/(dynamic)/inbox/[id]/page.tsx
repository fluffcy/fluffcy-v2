import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { markRead, type ChatMessage } from "@/app/actions/messages";
import { Thread } from "@/components/messages/Thread";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.inbox.title };
}

export default async function ConversationPage({ params }: PageProps<"/[lang]/inbox/[id]">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href(`/inbox/${id}`));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: rows }, { data: messages }] = await Promise.all([
    supabase.rpc("inbox"),
    supabase.from("messages").select("id, sender_id, body, kind, created_at").eq("conversation_id", id).order("created_at").limit(500),
  ]);
  // inbox() only returns conversations this user takes part in — anything else is a 404.
  const conv = (rows as { id: string; listing_id: string; listing_title: string; other_first_name: string }[] | null)?.find((r) => r.id === id);
  if (!conv) notFound();
  await markRead(id);
  const i = t.inbox;

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={href("/inbox")} className="text-sm font-semibold text-navy underline">← {i.back}</Link>
          <h1 className="mt-1 text-2xl font-extrabold text-navy">{conv.other_first_name}</h1>
          <p className="text-sm text-muted">{i.about.replace("{title}", conv.listing_title)}</p>
        </div>
        <Link href={href(`/listings/${conv.listing_id}`)} className="rounded-full border-2 border-navy px-4 py-2 text-sm font-bold text-navy hover:bg-cream">
          {i.viewListing}
        </Link>
      </div>
      <Thread
        conversationId={id}
        userId={profile.id}
        otherName={conv.other_first_name}
        initial={(messages ?? []) as ChatMessage[]}
        locale={locale}
        labels={{
          placeholder: i.placeholder, send: i.send, sending: i.sending, you: i.you,
          today: i.today, yesterday: i.yesterday, intro: i.intro, errors: i.errors,
          bookingEvents: t.booking.chat, viewBooking: t.booking.chat.view, bookingHref: href("/bookings/"),
        }}
      />
    </div>
  );
}
