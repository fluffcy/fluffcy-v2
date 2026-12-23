"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { sendContactMessage } from "@/lib/email";
import { getCurrentProfile } from "@/lib/auth";
import { CONTACT_TOPICS } from "@/lib/contact";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export type ContactState = {
  ok?: boolean;
  error?: keyof Dictionary["contact"]["errors"];
  values?: { name: string; email: string; topic: string; message: string };
};

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  topic: z.enum(CONTACT_TOPICS),
  message: z.string().trim().min(5).max(3000),
});

// At most 5 messages per visitor per hour, so the form can't be used to flood our inbox.
const LIMIT = 5;
const HOUR = 3_600_000;
const recent = new Map<string, number[]>();
function allowed(who: string) {
  const now = Date.now();
  for (const [k, times] of recent) if (times.every((t) => now - t > HOUR)) recent.delete(k);
  const times = (recent.get(who) ?? []).filter((t) => now - t < HOUR);
  if (times.length >= LIMIT) return false;
  recent.set(who, [...times, now]);
  return true;
}

export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const text = (k: string) => String(form.get(k) ?? "");
  const values = { name: text("name"), email: text("email"), topic: text("topic"), message: text("message") };
  if (text("website")) return { ok: true }; // hidden field that only spam bots fill in

  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "email" ? "email" : "required", values };

  const h = await headers();
  const profile = await getCurrentProfile();
  if (!allowed(profile?.id ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown")) return { error: "tooMany", values };

  const locale = isLocale(text("locale")) ? text("locale") : defaultLocale;
  const sent = await sendContactMessage({ ...parsed.data, locale, account: profile ? { id: profile.id, email: profile.email, role: profile.role } : null });
  return sent ? { ok: true } : { error: "failed", values };
}
