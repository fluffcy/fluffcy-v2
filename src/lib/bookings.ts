// Shared booking helpers (server + browser). The database recomputes everything — this is only for previews.
import type { ServiceCode } from "./services";

export type BookingStatus = "requested" | "declined" | "expired" | "accepted" | "paid" | "cancelled" | "completed" | "refunded";

export type Booking = {
  id: string;
  listing_id: string;
  owner_id: string;
  provider_id: string;
  conversation_id: string | null;
  start_date: string;
  end_date: string;
  units_per_day: number;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number;
  service_fee_pct: number;
  service_fee_cents: number;
  commission_cents: number;
  total_cents: number;
  payout_cents: number;
  note: string | null;
  decline_reason: string | null;
  status: BookingStatus;
  expires_at: string | null;
  paid_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export const BOOKING_COLUMNS =
  "id, listing_id, owner_id, provider_id, conversation_id, start_date, end_date, units_per_day, quantity, unit_price_cents, subtotal_cents, service_fee_pct, service_fee_cents, commission_cents, total_cents, payout_cents, note, decline_reason, status, expires_at, paid_at, completed_at, created_at";

/** Days between two YYYY-MM-DD dates (UTC-safe). */
export function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Days a booking uses: boarding counts nights, everything else counts each day. */
export function bookingDays(service: ServiceCode, start: string, end: string): string[] {
  const n = service === "boarding" ? dayDiff(start, end) : dayDiff(start, end) + 1;
  return Array.from({ length: Math.max(0, n) }, (_, i) => new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
}

export function quote(opts: {
  service: ServiceCode;
  start: string;
  end: string;
  unitsPerDay: number;
  priceCents: number;
  feePct: number;
  /** Smallest fee per booking, in cents (the `min_service_fee_eur` setting × 100). */
  minFeeCents?: number;
}) {
  const days = bookingDays(opts.service, opts.start, opts.end).length;
  const quantity = opts.service === "boarding" ? days : days * opts.unitsPerDay;
  const subtotal = quantity * opts.priceCents;
  const pctFee = Math.round((subtotal * opts.feePct) / 100);
  const fee = subtotal > 0 ? Math.max(pctFee, opts.minFeeCents ?? 0) : 0;
  return { days, quantity, subtotal, fee, minApplied: fee > pctFee, total: subtotal + fee };
}

/** "Mon 14 Dec" or "14–18 Dec 2026" style ranges. */
export function formatRange(start: string, end: string, locale = "en") {
  const l = locale === "en" ? "en-GB" : locale;
  const s = new Date(`${start}T12:00:00Z`);
  const e = new Date(`${end}T12:00:00Z`);
  const opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" };
  if (start === end) return s.toLocaleDateString(l, { ...opts, year: "numeric" });
  return `${s.toLocaleDateString(l, opts)} – ${e.toLocaleDateString(l, { ...opts, year: "numeric" })}`;
}

export function formatDeadline(iso: string | null, locale = "en") {
  if (!iso) return "";
  return new Date(iso).toLocaleString(locale === "en" ? "en-GB" : locale, {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Nicosia",
  });
}

/** Chat system messages are stored as "booking:<event>:<booking id>" and translated when shown. */
export function parseBookingNote(body: string): { event: string; bookingId: string } | null {
  const m = /^booking:([a-z_]+):([0-9a-f-]{36})$/.exec(body);
  return m ? { event: m[1], bookingId: m[2] } : null;
}

/** Today in Cyprus as YYYY-MM-DD. */
export function cyprusToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Nicosia" }).format(new Date());
}

/** Reviews can be written for 14 days after a booking is completed (the database enforces this too). */
export const REVIEW_DAYS = 14;
export function reviewDeadline(completedAt: string | null): Date | null {
  return completedAt ? new Date(Date.parse(completedAt) + REVIEW_DAYS * 86_400_000) : null;
}
export function reviewWindowOpen(completedAt: string | null): boolean {
  const d = reviewDeadline(completedAt);
  return !!d && d.getTime() > Date.now();
}
