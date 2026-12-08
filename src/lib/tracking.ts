import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

// Funnel events for the Meta Pixel. Server code can't run the pixel, so it leaves the event in a
// short-lived cookie; the browser (components/Tracking.tsx) sends it on the next page and clears it.
// Nothing is sent unless the visitor accepted cookies and NEXT_PUBLIC_META_PIXEL_ID is set.

export const EVENT_COOKIE = "fl_ev";

export type FunnelEvent =
  | { name: "CompleteRegistration"; params: { role: string } }
  | { name: "EmailVerified"; params?: { role?: string } }
  | { name: "ListingStarted"; params: { service: string } }
  | { name: "SubmitApplication"; params?: Record<string, never> }
  | { name: "BookingRequested"; params?: Record<string, never> };

const opts = { path: "/", maxAge: 120, sameSite: "lax" as const, httpOnly: false };

/** From a server action. */
export async function queueEvent(event: FunnelEvent) {
  if (!process.env.NEXT_PUBLIC_META_PIXEL_ID) return;
  (await cookies()).set(EVENT_COOKIE, JSON.stringify(event), opts);
}

/** From a route handler that returns its own redirect response. */
export function queueEventOn(res: NextResponse, event: FunnelEvent) {
  if (process.env.NEXT_PUBLIC_META_PIXEL_ID) res.cookies.set(EVENT_COOKIE, JSON.stringify(event), opts);
  return res;
}
