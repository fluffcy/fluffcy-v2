"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { onNewMessage } from "@/lib/realtime";
import { parseBookingNote } from "@/lib/bookings";
import { markRead, sendMessage, type ChatMessage, type MessageErrorKey } from "@/app/actions/messages";
import { inputClass } from "@/components/ui";

export type ThreadLabels = {
  placeholder: string;
  send: string;
  sending: string;
  you: string;
  today: string;
  yesterday: string;
  intro: string;
  errors: Record<MessageErrorKey, string>;
  /** Booking updates posted in the chat ("booking:<event>:<id>") */
  bookingEvents: Record<string, string>;
  viewBooking: string;
  bookingHref: string; // e.g. "/bookings/"
};

function dayLabel(iso: string, locale: string, l: ThreadLabels) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return l.today;
  if (d.toDateString() === y.toDateString()) return l.yesterday;
  return d.toLocaleDateString(locale === "en" ? "en-GB" : locale, { weekday: "short", day: "numeric", month: "short" });
}

/** Conversation view: messages, live updates (Supabase Realtime) and the message box. */
export function Thread({
  conversationId,
  userId,
  otherName,
  initial,
  labels,
  locale,
}: {
  conversationId: string;
  userId: string;
  otherName: string;
  initial: ChatMessage[];
  labels: ThreadLabels;
  locale: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<MessageErrorKey | null>(null);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  // Live: new messages from the other person appear without reloading.
  useEffect(
    () =>
      onNewMessage((row) => {
        const m = row as ChatMessage;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        if (m.sender_id !== userId) markRead(conversationId);
      }, conversationId),
    [conversationId, userId],
  );

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function send() {
    const body = text.trim();
    if (!body || pending) return;
    setError(null);
    start(async () => {
      const res = await sendMessage(conversationId, body);
      if (res.ok) {
        setText("");
        setMessages((prev) => (prev.some((x) => x.id === res.message.id) ? prev : [...prev, res.message]));
      } else setError(res.error);
    });
  }

  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale === "en" ? "en-GB" : locale, { hour: "2-digit", minute: "2-digit" });
  // Day heading ("Today", "Mon 7 Dec") above the first message of each day.
  const days = messages.map((m) => dayLabel(m.created_at, locale, labels));

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-cream-200">
      <div className="flex-1 space-y-2 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 && <p className="mx-auto max-w-sm rounded-2xl bg-cream p-4 text-center text-sm text-muted">{labels.intro}</p>}
        {messages.map((m, idx) => {
          const day = days[idx];
          const showDay = idx === 0 || days[idx - 1] !== day;
          const mine = m.sender_id === userId;
          return (
            <div key={m.id}>
              {showDay && <p className="my-3 text-center text-xs font-semibold text-muted">{day}</p>}
              {m.kind === "system" ? (
                (() => {
                  const note = parseBookingNote(m.body);
                  return (
                    <p className="mx-auto max-w-md rounded-xl bg-cream px-3 py-2 text-center text-xs text-navy">
                      {note ? labels.bookingEvents[note.event] ?? note.event : m.body}
                      {note && (
                        <>
                          {" · "}
                          <Link href={`${labels.bookingHref}${note.bookingId}`} className="font-bold underline">{labels.viewBooking}</Link>
                        </>
                      )}
                      <span className="ml-1 text-muted">{time(m.created_at)}</span>
                    </p>
                  );
                })()
              ) : (
                <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? "rounded-br-sm bg-navy text-white" : "rounded-bl-sm bg-mint-100 text-ink"}`}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-1 text-right text-[11px] ${mine ? "text-white/60" : "text-muted"}`}>
                      {mine ? labels.you : otherName} · {time(m.created_at)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="border-t border-cream-200 p-3"
      >
        {error && <p role="alert" className="mb-2 text-sm text-red-700">{labels.errors[error]}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={labels.placeholder}
            aria-label={labels.placeholder}
            className={`${inputClass} max-h-40 min-h-12 resize-none`}
          />
          <button type="submit" disabled={pending || !text.trim()} className="h-12 shrink-0 rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-50">
            {pending ? labels.sending : labels.send}
          </button>
        </div>
      </form>
    </div>
  );
}
