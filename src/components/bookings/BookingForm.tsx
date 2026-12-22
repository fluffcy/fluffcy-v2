"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { requestBooking, type BookingFormState } from "@/app/actions/bookings";
import { bookingDays, quote } from "@/lib/bookings";
import { formatEuro, isAvailable } from "@/lib/listings";
import type { ServiceCode } from "@/lib/services";
import { Alert, Field, SubmitButton, inputClass } from "@/components/ui";
import { MonthCalendar, type CalendarLabels } from "@/components/listings/MonthCalendar";

export type BookingFormLabels = {
  startDate: string;
  endDate: string;
  checkIn: string;
  checkOut: string;
  perDay: string;
  pets: string;
  noPets: string;
  addPet: string;
  note: string;
  notePlaceholder: string;
  priceTitle: string;
  subtotal: string;
  serviceFee: string;
  serviceFeeMin: string;
  total: string;
  payNote: string;
  send: string;
  unavailableDays: string;
  errors: Record<string, string>;
};

export function BookingForm({
  listingId,
  service,
  unitLabel,
  unitsWord,
  priceCents,
  feePct,
  minFeeCents = 0,
  weekdays,
  blocked,
  today,
  pets,
  providerName,
  labels,
  calendarLabels,
  addPetHref,
  locale,
}: {
  listingId: string;
  service: ServiceCode;
  unitLabel: string;
  unitsWord: string;
  priceCents: number;
  feePct: number;
  minFeeCents?: number;
  weekdays: number[];
  /** Exceptions + fully booked days */
  blocked: { date: string; status: "open" | "blocked" }[];
  today: string;
  pets: { id: string; name: string; species: string }[];
  providerName: string;
  labels: BookingFormLabels;
  calendarLabels: CalendarLabels;
  addPetHref: string;
  locale: string;
}) {
  const [state, action] = useActionState<BookingFormState, FormData>(requestBooking, {});
  const boarding = service === "boarding";
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [units, setUnits] = useState(1);
  const [chosenPets, setChosenPets] = useState<string[]>(pets.length === 1 ? [pets[0].id] : []);
  const [note, setNote] = useState("");
  const exceptions = useMemo(() => new Map(blocked.map((b) => [b.date, b.status] as const)), [blocked]);

  const endDate = end || (boarding ? "" : start);
  const validRange = !!start && !!endDate && (boarding ? endDate > start : endDate >= start);
  const days = validRange ? bookingDays(service, start, endDate) : [];
  const unavailable = days.filter((d) => !isAvailable(d, weekdays, exceptions));
  const q = validRange ? quote({ service, start, end: endDate, unitsPerDay: units, priceCents, feePct, minFeeCents }) : null;
  const canSend = validRange && unavailable.length === 0 && chosenPets.length > 0 && days.length <= 61;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <form action={action} className="space-y-6">
        <input type="hidden" name="listing_id" value={listingId} />
        <input type="hidden" name="locale" value={locale} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={boarding ? labels.checkIn : labels.startDate}>
            <input type="date" name="start" required min={today} value={start} onChange={(e) => { setStart(e.target.value); if (end && end < e.target.value) setEnd(""); }} className={inputClass} />
          </Field>
          <Field label={boarding ? labels.checkOut : labels.endDate}>
            <input type="date" name="end" required={boarding} min={start || today} value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
          </Field>
        </div>

        {!boarding && (
          <Field label={labels.perDay.replace("{unit}", unitsWord)}>
            <select name="units" value={units} onChange={(e) => setUnits(Number(e.target.value))} className={`${inputClass} max-w-32`}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-navy">{labels.pets}</legend>
          {pets.length === 0 ? (
            <Alert kind="info">
              {labels.noPets} <Link href={addPetHref} className="font-semibold underline">{labels.addPet}</Link>
            </Alert>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pets.map((p) => {
                const on = chosenPets.includes(p.id);
                return (
                  <label key={p.id} className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-navy ring-cream-200"}`}>
                    <input type="checkbox" name="pets" value={p.id} checked={on} onChange={() => setChosenPets(on ? chosenPets.filter((x) => x !== p.id) : [...chosenPets, p.id])} className="sr-only" />
                    {p.name}
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        <Field label={labels.note.replace("{name}", providerName)}>
          <textarea name="note" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={labels.notePlaceholder} className={inputClass} />
        </Field>

        {unavailable.length > 0 && <Alert kind="error">{labels.errors.unavailable}</Alert>}
        {state.error && <Alert kind="error">{labels.errors[state.error] ?? labels.errors.generic}</Alert>}
        <SubmitButton className={`w-full sm:w-auto ${canSend ? "" : "pointer-events-none opacity-50"}`}>{labels.send}</SubmitButton>
        <p className="text-sm text-muted">{labels.payNote.replace("{name}", providerName)}</p>
      </form>

      <aside className="space-y-4">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-cream-200">
          <h2 className="font-bold text-navy">{labels.priceTitle}</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>{labels.subtotal.replace("{qty}", String(q?.quantity ?? 0)).replace("{price}", `${formatEuro(priceCents, locale)} ${unitLabel}`)}</dt>
              <dd>{formatEuro(q?.subtotal ?? 0, locale)}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>{q?.minApplied ? labels.serviceFeeMin.replace("{min}", formatEuro(minFeeCents, locale)) : labels.serviceFee.replace("{pct}", String(feePct))}</dt>
              <dd>{formatEuro(q?.fee ?? 0, locale)}</dd>
            </div>
            <div className="flex justify-between border-t border-cream-200 pt-2 text-base font-extrabold text-navy">
              <dt>{labels.total}</dt>
              <dd>{formatEuro(q?.total ?? 0, locale)}</dd>
            </div>
          </dl>
        </div>
        <div className="rounded-3xl bg-white p-4 ring-1 ring-cream-200">
          <MonthCalendar weekdays={weekdays} exceptions={exceptions} labels={calendarLabels} locale={locale} monthsAhead={6} />
          <p className="mt-2 text-xs text-muted">{labels.unavailableDays}</p>
        </div>
      </aside>
    </div>
  );
}
