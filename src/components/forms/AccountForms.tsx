"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { deleteAccount, savePet, updateProfile, type DeleteAccountState } from "@/app/actions/account";
import type { FormState } from "@/app/actions/types";
import type { Dictionary } from "@/i18n/dictionaries";
import { Alert, Field, Input, PhoneInput, SubmitButton, inputClass } from "@/components/ui";

const initial: FormState = {};

export function ProfileForm({
  t,
  values,
}: {
  t: Pick<Dictionary, "auth" | "account">;
  values: { full_name: string; phone: string };
}) {
  const [state, action] = useActionState(updateProfile, { values });
  const v = state.values ?? values;
  return (
    <form action={action} className="space-y-5">
      <Field label={t.auth.fullName}>
        <Input name="full_name" required maxLength={100} defaultValue={v.full_name} key={`n-${v.full_name}`} />
      </Field>
      <Field label={t.auth.phone} hint={t.auth.phoneHint}>
        <PhoneInput name="phone" required minLength={5} maxLength={25} autoComplete="tel-national" defaultValue={v.phone} key={`p-${v.phone}`} />
      </Field>
      {state.error && <Alert kind="error">{t.auth.errors[state.error]}</Alert>}
      {state.ok && <Alert kind="success">{t.account.saved}</Alert>}
      <SubmitButton>{t.account.save}</SubmitButton>
    </form>
  );
}

export type PetValues = {
  id?: string;
  name: string;
  species: string;
  breed: string;
  birth_year: string;
  size: string;
  notes: string;
};

export function PetForm({
  t,
  errors,
  locale,
  pet,
  cancelHref,
  next,
}: {
  t: Dictionary["pets"];
  errors: Dictionary["auth"]["errors"];
  locale: string;
  pet?: PetValues;
  cancelHref: string;
  /** Where to go after saving (e.g. back to a booking request) */
  next?: string;
}) {
  const [state, action] = useActionState(savePet, initial);
  const v = state.values ?? pet ?? { name: "", species: "dog", breed: "", birth_year: "", size: "", notes: "" };
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {pet?.id && <input type="hidden" name="pet_id" value={pet.id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.name}>
          <Input name="name" required maxLength={60} defaultValue={v.name} />
        </Field>
        <Field label={t.species}>
          <select name="species" defaultValue={v.species} className={inputClass}>
            {Object.entries(t.speciesOptions).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label={t.breed} optional={t.optional}>
          <Input name="breed" maxLength={80} defaultValue={v.breed} />
        </Field>
        <Field label={t.birthYear} optional={t.optional}>
          <Input name="birth_year" type="number" inputMode="numeric" min={1980} max={2100} defaultValue={v.birth_year} />
        </Field>
        <Field label={t.size} optional={t.optional}>
          <select name="size" defaultValue={v.size} className={inputClass}>
            <option value="">—</option>
            {Object.entries(t.sizeOptions).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t.notes} hint={t.notesHint} optional={t.optional}>
        <textarea name="notes" rows={4} maxLength={2000} defaultValue={v.notes} className={inputClass} />
      </Field>
      {state.error && <Alert kind="error">{errors[state.error]}</Alert>}
      <div className="flex items-center gap-4">
        <SubmitButton>{t.save}</SubmitButton>
        <Link href={cancelHref} className="font-semibold text-navy underline">{t.cancel}</Link>
      </div>
    </form>
  );
}

function DeleteButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-full bg-red-600 px-6 py-3 font-bold text-white transition hover:bg-red-700 disabled:opacity-60">
      {pending ? "…" : label}
    </button>
  );
}

export function DeleteAccountForm({ t, locale }: { t: Dictionary["account"]["delete"]; locale: string }) {
  const [state, action] = useActionState(deleteAccount, {} as DeleteAccountState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <p className="text-sm text-ink">{t.text}</p>
      <label className="flex items-start gap-3 text-sm text-ink">
        <input type="checkbox" name="confirm" className="mt-0.5 h-5 w-5 accent-red-600" />
        <span>{t.confirm}</span>
      </label>
      {state.error && <Alert kind="error">{t.errors[state.error]}</Alert>}
      <DeleteButton label={t.button} />
    </form>
  );
}
