"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { homeFor, safeNext } from "@/lib/auth";
import { createPublicClient } from "@/lib/supabase/public";
import { isGuessable, MIN_PASSWORD } from "@/lib/password";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { addBrevoContact } from "@/lib/email";
import { queueEvent } from "@/lib/tracking";
import { cookies } from "next/headers";
import { readSource, SOURCE_COOKIE } from "@/lib/source";
import type { AuthErrorKey, FormState } from "./types";

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const confirmUrl = () => `${siteUrl()}/api/auth/confirm`;

function localeFrom(form: FormData): Locale {
  const l = String(form.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
}

function mapError(err: { code?: string; status?: number; message?: string } | null): AuthErrorKey {
  if (!err) return "generic";
  switch (err.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "user_already_exists":
    case "email_exists":
      return "emailTaken";
    case "weak_password":
      return "weakPassword";
    case "same_password":
      return "samePassword";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rateLimited";
    case "email_address_invalid":
      return "invalidEmail";
  }
  if (err.status === 429) return "rateLimited";
  return "generic";
}

// ---------- Sign up ----------
const signupSchema = z.object({
  full_name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(72),
  role: z.enum(["owner", "carer", "vet"]),
  terms: z.literal("on"),
});

export async function signup(_prev: FormState, form: FormData): Promise<FormState> {
  const locale = localeFrom(form);
  const raw = Object.fromEntries(form);
  const values = {
    full_name: String(raw.full_name ?? ""),
    phone: String(raw.phone ?? ""),
    email: String(raw.email ?? ""),
    role: String(raw.role ?? ""),
  };
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const error: AuthErrorKey =
      field === "terms" ? "acceptTerms" : field === "email" ? "invalidEmail" : field === "password" ? "weakPassword" : "required";
    return { error, values };
  }
  const d = parsed.data;
  if (isGuessable(d.password)) return { error: "guessablePassword", values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: confirmUrl(),
      // "next" brings them back to the sitter they chose, even if the email is opened on another device.
      data: { full_name: d.full_name, phone: d.phone, role: d.role, locale, next: safeNext(raw.next), source: readSource((await cookies()).get(SOURCE_COOKIE)?.value) },
    },
  });
  if (error) return { error: mapError(error), values };
  // With email confirmation on, Supabase hides "already registered" by returning a user with no identities.
  if (data.user && data.user.identities?.length === 0) return { error: "emailTaken", values };

  after(() => addBrevoContact(d.email, d.full_name, d.role));
  await queueEvent({ name: "CompleteRegistration", params: { role: d.role } });
  redirect(`${localePath(locale, "/signup/check-email")}?email=${encodeURIComponent(d.email)}`);
}

export async function resendVerification(_prev: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "invalidEmail" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.data,
    options: { emailRedirectTo: confirmUrl() },
  });
  if (error) return { error: mapError(error) };
  return { ok: true };
}

// ---------- Log in / out ----------
export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const locale = localeFrom(form);
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "required", values: { email } };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: mapError(error), values: { email } };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, locale, suspended_at")
    .eq("id", data.user.id)
    .single();
  if (!profile) return { error: "generic", values: { email } };
  if (profile.suspended_at) {
    await supabase.auth.signOut();
    return { error: "suspended", values: { email } };
  }

  redirect(safeNext(form.get("next")) ?? homeFor(profile.role, isLocale(profile.locale) ? profile.locale : locale));
}

export async function logout(form: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(localePath(localeFrom(form), "/"));
}

// ---------- Forgot / reset password ----------
export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "invalidEmail", values: { email: String(form.get("email") ?? "") } };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: confirmUrl() });
  // Don't reveal whether the email exists — only surface rate limiting.
  if (error && mapError(error) === "rateLimited") return { error: "rateLimited", values: { email: email.data } };
  return { ok: true };
}

/** True when this session began with a link from our emails in the last hour (= they own the inbox). */
function cameFromEmailLink(amr: unknown) {
  const hourAgo = Date.now() / 1000 - 3600;
  return (
    Array.isArray(amr) &&
    amr.some((m) => ["otp", "recovery", "magiclink"].includes(m?.method) && Number(m?.timestamp) > hourAgo)
  );
}

/**
 * New password. From the account page the current password is required, so nobody can take over an
 * account that was left logged in. After a "forgot password" link the link itself is the proof.
 */
export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const current = String(form.get("current_password") ?? "");
  if (password.length < MIN_PASSWORD || password.length > 72) return { error: "weakPassword" };
  if (password !== String(form.get("confirm_password") ?? "")) return { error: "passwordMismatch" };
  if (isGuessable(password)) return { error: "guessablePassword" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  if (!email) return { error: "generic" };

  if (!(form.get("mode") === "reset" && cameFromEmailLink(data.claims.amr))) {
    if (!current) return { error: "wrongCurrentPassword" };
    if (current === password) return { error: "samePassword" };
    const checker = createPublicClient(); // separate client: doesn't touch this browser's login
    const { error } = await checker.auth.signInWithPassword({ email, password: current });
    if (error) return { error: mapError(error) === "rateLimited" ? "rateLimited" : error.code === "invalid_credentials" ? "wrongCurrentPassword" : "generic" };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: mapError(error) };
  await supabase.auth.signOut({ scope: "others" }); // log out other devices (and the check above)
  return { ok: true };
}
