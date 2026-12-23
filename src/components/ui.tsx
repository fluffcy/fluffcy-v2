"use client";

import { useFormStatus } from "react-dom";
import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-cream-200 bg-white px-4 py-3 text-ink outline-none transition placeholder:text-muted/70 focus:border-mint-600 focus:ring-2 focus:ring-mint/40";

export function Field({
  label,
  hint,
  optional,
  children,
}: {
  label: string;
  hint?: string;
  optional?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-navy">
        {label}
        {optional && <span className="ml-1 font-normal text-muted">({optional})</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

/** Password field with a show/hide button, so people can check what they typed. */
export function PasswordInput({ showLabel, hideLabel, ...props }: ComponentProps<"input"> & { showLabel: string; hideLabel: string }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={shown ? "text" : "password"} className={`${inputClass} pr-12 ${props.className ?? ""}`} />
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          setShown((v) => !v);
        }}
        aria-label={shown ? hideLabel : showLabel}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted hover:text-navy"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </span>
  );
}

// Most users are in Cyprus, so +357 is preselected. Typing a number that starts with + or 00 overrides the code.
const DIAL_CODES = [
  ["CY", "+357"], ["GR", "+30"], ["GB", "+44"], ["RU", "+7"], ["UA", "+380"], ["IL", "+972"],
  ["DE", "+49"], ["BG", "+359"], ["RO", "+40"], ["PL", "+48"], ["LB", "+961"], ["FR", "+33"],
] as const;

function splitPhone(full: string) {
  const v = full.trim();
  const match = [...DIAL_CODES].sort((a, b) => b[1].length - a[1].length).find(([, c]) => v.startsWith(c));
  return match ? { code: match[1], number: v.slice(match[1].length).trim() } : { code: "+357", number: v };
}

/** Phone field with a country-code picker. Submits one combined value under `name`, e.g. "+357 99123456". */
export function PhoneInput({ name, defaultValue = "", ...props }: Omit<ComponentProps<"input">, "defaultValue"> & { name: string; defaultValue?: string }) {
  const start = splitPhone(defaultValue);
  const [code, setCode] = useState<string>(start.code);
  const [number, setNumber] = useState(start.number);
  const n = number.trim();
  const full = !n ? "" : n.startsWith("+") ? n : n.startsWith("00") ? `+${n.slice(2)}` : `${code} ${n.replace(/^0+/, "")}`;
  return (
    <span className="flex gap-2">
      <select
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-label="Country code"
        className={`${inputClass.replace("w-full", "")} w-28 shrink-0 px-3`}
      >
        {DIAL_CODES.map(([cc, c]) => (
          <option key={cc} value={c}>{cc} {c}</option>
        ))}
      </select>
      <input {...props} type="tel" value={number} onChange={(e) => setNumber(e.target.value)} className={`${inputClass} min-w-0 flex-1 ${props.className ?? ""}`} />
      <input type="hidden" name={name} value={full} />
    </span>
  );
}

export function SubmitButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-full bg-navy px-6 py-3 font-bold text-white transition hover:bg-navy-700 disabled:opacity-60 ${className}`}
    >
      {pending ? "…" : children}
    </button>
  );
}

/** Submit button that asks "Are you sure?" first (for deletes). */
export function ConfirmButton({ message, children, className = "" }: { message: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

export function Alert({ kind, children }: { kind: "error" | "success" | "info"; children: ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-800 ring-red-200",
    success: "bg-mint-100 text-navy ring-mint",
    info: "bg-white text-navy ring-cream-200",
  }[kind];
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ring-1 ${styles}`}>
      {children}
    </p>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white p-6 shadow-sm ring-1 ring-cream-200 sm:p-8 ${className}`}>{children}</div>;
}

/** Success message that calls `onLeave` when the page is left, so the form is fresh again on return
 *  (Next.js keeps hidden pages alive, which would otherwise show the old message forever). */
export function DoneAlert({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  const here = useRef(true);
  useLayoutEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // Development re-runs effects right after mounting: only a real leave is still "gone" a moment later.
      queueMicrotask(() => {
        if (!here.current) onLeave();
      });
    };
  }, [onLeave]);
  return <Alert kind="success">{children}</Alert>;
}
