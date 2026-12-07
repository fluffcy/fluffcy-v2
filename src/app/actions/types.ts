import type { Dictionary } from "@/i18n/dictionaries";

export type AuthErrorKey = keyof Dictionary["auth"]["errors"];

/** What a form's Server Action returns to the form. */
export type FormState = {
  error?: AuthErrorKey;
  ok?: boolean;
  /** Echo of submitted values so the form can keep them after an error (never passwords). */
  values?: Record<string, string>;
};
