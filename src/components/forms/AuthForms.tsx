"use client";

import Link from "next/link";
import { useActionState, useCallback, useState } from "react";
import {
  login,
  requestPasswordReset,
  resendVerification,
  signup,
  updatePassword,
} from "@/app/actions/auth";
import type { FormState } from "@/app/actions/types";
import type { Dictionary } from "@/i18n/dictionaries";
import { Alert, DoneAlert, Field, Input, PasswordInput, PhoneInput, SubmitButton } from "@/components/ui";

type T = Dictionary["auth"];
const initial: FormState = {};

function ErrorAlert({ t, state }: { t: T; state: FormState }) {
  return state.error ? <Alert kind="error">{t.errors[state.error]}</Alert> : null;
}

// ---------- Sign up ----------
export function SignupForm({
  t,
  locale,
  next,
  links,
}: {
  t: T;
  locale: string;
  /** Page to return to after the email is confirmed (the sitter they chose). */
  next?: string;
  links: { terms: string; privacy: string; login: string };
}) {
  const [state, action] = useActionState(signup, initial);
  const [role, setRole] = useState(state.values?.role || "owner");
  const v = state.values ?? {};
  const [before, afterTerms] = t.acceptTerms.split("{terms}");
  const [middle, after] = afterTerms.split("{privacy}");
  // People sent here from "Book" may already have an account, so they see this first.
  const loginLine = (
    <p className="text-center text-sm text-muted">
      {t.haveAccount}{" "}
      <Link href={links.login} className="font-semibold text-navy underline">{t.loginButton}</Link>
    </p>
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {next && loginLine}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-navy">{t.accountType}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["owner", "carer", "vet"] as const).map((r) => (
            <label
              key={r}
              className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
                role === r ? "border-mint-600 bg-mint-100" : "border-cream-200 bg-white hover:border-mint"
              }`}
            >
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
                className="sr-only"
              />
              <span className="block font-bold text-navy">{t.roles[r].name}</span>
              <span className="mt-1 block text-xs text-muted">{t.roles[r].text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label={t.fullName}>
        <Input name="full_name" required maxLength={100} autoComplete="name" defaultValue={v.full_name} />
      </Field>
      <Field label={t.phone} hint={t.phoneHint}>
        <PhoneInput name="phone" required minLength={5} maxLength={25} autoComplete="tel-national" placeholder="99 123456" defaultValue={v.phone} />
      </Field>
      <Field label={t.email}>
        <Input name="email" type="email" required autoComplete="email" defaultValue={v.email} />
      </Field>
      <Field label={t.password} hint={t.passwordHint}>
        <PasswordInput name="password" required minLength={8} maxLength={72} autoComplete="new-password" showLabel={t.showPassword} hideLabel={t.hidePassword} />
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" required className="mt-0.5 h-5 w-5 accent-navy" />
        <span>
          {before}
          <Link href={links.terms} target="_blank" className="font-semibold text-navy underline">{t.terms}</Link>
          {middle}
          <Link href={links.privacy} target="_blank" className="font-semibold text-navy underline">{t.privacy}</Link>
          {after}
        </span>
      </label>

      <ErrorAlert t={t} state={state} />
      <SubmitButton className="w-full">{t.signupButton}</SubmitButton>
      {!next && loginLine}
    </form>
  );
}

// ---------- Log in ----------
export function LoginForm({
  t,
  locale,
  next,
  linkError,
  links,
}: {
  t: T;
  locale: string;
  next?: string;
  linkError?: boolean;
  links: { forgot: string; signup: string };
}) {
  const [state, action] = useActionState(login, initial);
  return (
    <div className="space-y-5">
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {linkError && !state.error && <Alert kind="error">{t.errors.linkInvalid}</Alert>}
      <Field label={t.email}>
        <Input name="email" type="email" required autoComplete="email" defaultValue={state.values?.email} />
      </Field>
      <Field label={t.password}>
        <PasswordInput name="password" required autoComplete="current-password" showLabel={t.showPassword} hideLabel={t.hidePassword} />
      </Field>
      <div className="text-right text-sm">
        <Link href={links.forgot} className="font-semibold text-navy underline">{t.forgotLink}</Link>
      </div>
      <ErrorAlert t={t} state={state} />
      <SubmitButton className="w-full">{t.loginButton}</SubmitButton>
    </form>
    {/* Separate form (forms can't be nested) */}
    {state.error === "emailNotConfirmed" && state.values?.email && (
      <ResendButton t={t} email={state.values.email} />
    )}
    <p className="text-center text-sm text-muted">
      {t.noAccount}{" "}
      <Link href={links.signup} className="font-semibold text-navy underline">{t.signupButton}</Link>
    </p>
    </div>
  );
}

// ---------- Resend verification ----------
export function ResendButton({ t, email }: { t: T; email: string }) {
  const [state, action, pending] = useActionState(resendVerification, initial);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="email" value={email} />
      {state.ok ? (
        <Alert kind="success">{t.resent}</Alert>
      ) : (
        <>
          <ErrorAlert t={t} state={state} />
          <button type="submit" disabled={pending} className="text-sm font-semibold text-navy underline disabled:opacity-60">
            {t.resend}
          </button>
        </>
      )}
    </form>
  );
}

// ---------- Forgot password ----------
export function ForgotForm({ t }: { t: T }) {
  const [state, action] = useActionState(requestPasswordReset, initial);
  if (state.ok) return <Alert kind="success">{t.forgotSent}</Alert>;
  return (
    <form action={action} className="space-y-5">
      <Field label={t.email}>
        <Input name="email" type="email" required autoComplete="email" defaultValue={state.values?.email} />
      </Field>
      <ErrorAlert t={t} state={state} />
      <SubmitButton className="w-full">{t.forgotButton}</SubmitButton>
    </form>
  );
}

// ---------- New password (after reset link, or from account page) ----------
/** Leaving the page clears typed passwords (Next.js keeps hidden pages, including what was typed). */
const clearOnLeave = (form: HTMLFormElement | null) => () => form?.reset();

type NewPasswordProps = {
  t: T;
  /** "change" (account page) also asks for the current password */
  mode: "change" | "reset";
  buttonLabel: string;
  successText: string;
  continueHref?: string;
  continueLabel?: string;
  forgotHref?: string;
};

export function NewPasswordForm(props: NewPasswordProps) {
  const [round, setRound] = useState(0);
  const restart = useCallback(() => setRound((n) => n + 1), []);
  return <NewPasswordFields key={round} {...props} onLeave={restart} />;
}

function NewPasswordFields({
  t,
  mode,
  buttonLabel,
  successText,
  continueHref,
  continueLabel,
  forgotHref,
  onLeave,
}: NewPasswordProps & { onLeave: () => void }) {
  const [state, action] = useActionState(updatePassword, initial);
  const eye = { showLabel: t.showPassword, hideLabel: t.hidePassword };
  if (state.ok)
    return (
      <div className="space-y-5">
        <DoneAlert onLeave={onLeave}>{successText}</DoneAlert>
        {continueHref && (
          <Link href={continueHref} className="inline-block rounded-full bg-navy px-6 py-3 font-bold text-white">
            {continueLabel}
          </Link>
        )}
      </div>
    );
  return (
    <form ref={clearOnLeave} action={action} className="space-y-5">
      <input type="hidden" name="mode" value={mode} />
      {mode === "change" && (
        <div>
          <Field label={t.currentPassword}>
            <PasswordInput name="current_password" required maxLength={72} autoComplete="current-password" {...eye} />
          </Field>
          {forgotHref && <Link href={forgotHref} className="mt-1 inline-block text-xs font-semibold text-navy underline">{t.forgotLink}</Link>}
        </div>
      )}
      <Field label={t.newPassword} hint={t.passwordHint}>
        <PasswordInput name="password" required minLength={8} maxLength={72} autoComplete="new-password" {...eye} />
      </Field>
      <Field label={t.confirmPassword}>
        <PasswordInput name="confirm_password" required minLength={8} maxLength={72} autoComplete="new-password" {...eye} />
      </Field>
      <ErrorAlert t={t} state={state} />
      <SubmitButton>{buttonLabel}</SubmitButton>
    </form>
  );
}
