"use client";

import { useActionState, useCallback, useState } from "react";
import { sendContact, type ContactState } from "@/app/actions/contact";
import type { Dictionary } from "@/i18n/dictionaries";
import { CONTACT_TOPICS } from "@/lib/contact";
import { Alert, DoneAlert, Field, Input, SubmitButton, inputClass } from "@/components/ui";

type Props = {
  t: Dictionary["contact"];
  locale: string;
  defaults: { name: string; email: string; topic: string };
};

export function ContactForm(props: Props) {
  const [round, setRound] = useState(0);
  const restart = useCallback(() => setRound((n) => n + 1), []);
  return <ContactFields key={round} {...props} onLeave={restart} />;
}

function ContactFields({ t, locale, defaults, onLeave }: Props & { onLeave: () => void }) {
  const [state, action] = useActionState(sendContact, {} as ContactState);
  // Controlled fields: React clears uncontrolled ones after a submit, which would lose the message on an error.
  const [name, setName] = useState(defaults.name);
  const [email, setEmail] = useState(defaults.email);
  const [topic, setTopic] = useState(defaults.topic);
  const [message, setMessage] = useState("");

  if (state.ok) return <DoneAlert onLeave={onLeave}>{t.sent}</DoneAlert>;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <div className="hidden" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <Field label={t.topic}>
        <select name="topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={inputClass}>
          {CONTACT_TOPICS.map((x) => <option key={x} value={x}>{t.topics[x]}</option>)}
        </select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.name}>
          <Input name="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.email}>
          <Input name="email" type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>
      <Field label={t.message}>
        <textarea name="message" required minLength={5} maxLength={3000} rows={6} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} />
      </Field>
      {state.error && <Alert kind="error">{t.errors[state.error]}</Alert>}
      <SubmitButton>{t.send}</SubmitButton>
    </form>
  );
}
