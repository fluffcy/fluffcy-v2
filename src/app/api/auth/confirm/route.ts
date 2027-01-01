import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { homeFor, safeNext } from "@/lib/auth";
import { defaultLocale, isLocale, localePath } from "@/i18n/config";
import { siteUrl } from "@/lib/stripe";
import { queueEventOn } from "@/lib/tracking";

// Target of the links in Supabase emails (verify email, reset password).
// The email templates link to: <site>/api/auth/confirm?token_hash=...&type=email|recovery
//
// The one-time token is NOT used when the link is opened (GET). Email security scanners
// (Outlook Safe Links, university and company mail filters) open every link in an email
// before the person does, which used the token up and showed people "link expired".
// So GET only shows a page with a button, and the token is used when that button POSTs here.

const OTP_TYPES = ["email", "recovery", "signup", "invite", "magiclink", "email_change"] as const;
const isOtpType = (v: string | null): v is EmailOtpType => !!v && (OTP_TYPES as readonly string[]).includes(v);

// Behind Render the request origin is the internal address (localhost:10000), so use the public site URL.
const to = (path: string, status = 303) => NextResponse.redirect(new URL(path, siteUrl()), status);

/** Best guess at the person's language before we know who they are. */
function preferredLocale(request: NextRequest) {
  const header = request.headers.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (isLocale(code)) return code;
  }
  return defaultLocale;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  if (!tokenHash || !isOtpType(type)) return to("/login?error=link", 307);
  const qs = new URLSearchParams({ token_hash: tokenHash, type });
  return to(`${localePath(preferredLocale(request), "/confirm")}?${qs}`, 307);
}

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const tokenHash = String(form.get("token_hash") ?? "");
  const type = String(form.get("type") ?? "");
  const lang = String(form.get("locale") ?? "");
  const fallbackLocale = isLocale(lang) ? lang : defaultLocale;
  if (!tokenHash || !isOtpType(type)) return to(`${localePath(fallbackLocale, "/login")}?error=link`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error || !data.user) return to(`${localePath(fallbackLocale, "/login")}?error=link`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, locale")
    .eq("id", data.user.id)
    .single();
  const locale = profile && isLocale(profile.locale) ? profile.locale : fallbackLocale;

  if (type === "recovery") return to(localePath(locale, "/reset-password"));
  // New owners who came from a sitter's "Book" or "Message" button go back to that sitter.
  const firstConfirm = type === "email" || type === "signup";
  const next = firstConfirm && profile?.role === "owner" ? safeNext(data.user.user_metadata?.next) : null;
  return queueEventOn(to(next ?? (profile ? homeFor(profile.role, locale, true) : localePath(locale, "/"))), { name: "EmailVerified", params: { role: profile?.role } });
}
