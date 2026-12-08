import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { dateLocale } from "@/i18n/config";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { parseBookingNote } from "@/lib/bookings";

// Depends on the logged-in user, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.inbox.title };
}

type Row = {
  id: string;
  listing_title: string;
  other_first_name: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_sender_id: string | null;
  unread: number;
};

export default async function InboxPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/inbox"));
  const supabase = await createClient();
  const { data } = await supabase.rpc("inbox");
  const rows = (data ?? []) as Row[];
  const i = t.inbox;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString(dateLocale(locale), { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short" });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-extrabold text-navy">{i.title}</h1>
      {rows.length === 0 ? (
        <Card className="text-center">
          <p className="text-5xl" aria-hidden="true">💬</p>
          <p className="mt-4 font-bold text-navy">{i.empty}</p>
          <p className="mt-1 text-sm text-muted">{i.emptyHint}</p>
          <Link href={href("/search")} className="mt-6 inline-block rounded-full bg-navy px-6 py-3 font-bold text-white">{i.findCare}</Link>
        </Card>
      ) : (
        <ul className="divide-y divide-cream-200 overflow-hidden rounded-3xl bg-white ring-1 ring-cream-200">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={href(`/inbox/${r.id}`)} className="flex items-center gap-4 p-4 hover:bg-cream/60">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mint-100 text-lg font-extrabold text-navy">
                  {r.other_first_name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-navy ${r.unread ? "font-extrabold" : "font-semibold"}`}>{r.other_first_name}</span>
                    {r.last_message_at && <span className="shrink-0 text-xs text-muted">{fmt(r.last_message_at)}</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">{i.about.replace("{title}", r.listing_title)}</span>
                  <span className={`block truncate text-sm ${r.unread ? "font-semibold text-ink" : "text-muted"}`}>
                    {r.last_sender_id === profile.id && `${i.you}: `}
                    {(() => {
                      const note = parseBookingNote(r.last_message_preview ?? "");
                      return note ? (t.booking.chat as Record<string, string>)[note.event] ?? "" : (r.last_message_preview ?? "");
                    })()}
                  </span>
                </span>
                {r.unread > 0 && (
                  <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{r.unread}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
