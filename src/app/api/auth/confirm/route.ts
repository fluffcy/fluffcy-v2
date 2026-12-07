import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth";
import { defaultLocale, isLocale, localePath } from "@/i18n/config";

// Target of the links in Supabase emails (verify email, reset password).
// The email templates link to: <site>/api/auth/confirm?token_hash=...&type=email|recovery
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl.origin));

  if (!tokenHash || !type) return to("/login?error=link");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error || !data.user) return to("/login?error=link");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, locale")
    .eq("id", data.user.id)
    .single();
  const locale = profile && isLocale(profile.locale) ? profile.locale : defaultLocale;

  if (type === "recovery") return to(localePath(locale, "/reset-password"));
  return to(profile ? homeFor(profile.role, locale, true) : localePath(locale, "/"));
}
