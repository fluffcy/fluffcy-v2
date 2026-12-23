"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addPhoto,
  createListing,
  makeCoverPhoto,
  recordIdDocument,
  removePhoto,
  saveAvailability,
  saveDetails,
  saveLocation,
  saveQuestionnaire,
  submitForReview,
  type ListingFormState,
} from "@/app/actions/listings";
import type { Dictionary } from "@/i18n/dictionaries";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { resizeImage } from "@/lib/image";
import { MAX_PHOTOS, photoUrl, type BookingMode } from "@/lib/listings";
import { SERVICE_TYPES, type ServiceCode } from "@/lib/services";
import { ANIMALS, EXPERIENCE, MIN_ANSWER, type QuestionnaireAnswers } from "@/lib/questionnaire";
import { Alert, Field, Input, SubmitButton, inputClass } from "@/components/ui";
import { MapView } from "@/components/map/MapView";
import { MonthCalendar, type CalendarLabels } from "./MonthCalendar";

type F = Dictionary["listingForm"];
const initial: ListingFormState = {};

function Status({ t, state, okText }: { t: F; state: ListingFormState; okText?: string }) {
  if (state.error) return <Alert kind="error">{t.errors[state.error]}</Alert>;
  if (state.ok) return <Alert kind="success">{okText ?? t.saved}</Alert>;
  return null;
}

// ---------- Step 0: choose service + title ----------
export function NewListingForm({
  t,
  services,
  serviceNames,
  locale,
}: {
  t: F;
  services: ServiceCode[];
  serviceNames: Record<string, { name: string; short: string }>;
  locale: string;
}) {
  const [state, action] = useActionState(createListing, initial);
  const [service, setService] = useState<ServiceCode>(services[0]);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      <fieldset>
        <legend className="mb-3 font-semibold text-navy">{t.chooseService}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {services.map((code) => {
            const s = SERVICE_TYPES.find((x) => x.code === code)!;
            return (
              <label
                key={code}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition ${
                  service === code ? "border-mint-600 bg-mint-100" : "border-cream-200 bg-white hover:border-mint"
                }`}
              >
                <input type="radio" name="service_type" value={code} checked={service === code} onChange={() => setService(code)} className="sr-only" />
                <span className="text-2xl" aria-hidden="true">{s.icon}</span>
                <span>
                  <span className="block font-bold text-navy">{serviceNames[code].name}</span>
                  <span className="block text-xs text-muted">{serviceNames[code].short}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <Field label={t.titleLabel} hint={t.titleHint}>
        <Input name="title" required minLength={5} maxLength={80} />
      </Field>
      <Status t={t} state={state} />
      <SubmitButton>{t.create}</SubmitButton>
    </form>
  );
}

// ---------- Step 1: details ----------
export function DetailsForm({
  t,
  listing,
  unitLabel,
  isVet,
  locked,
  nextHref,
}: {
  t: F;
  listing: { id: string; title: string; description: string; qualifications: string; price_cents: number | null; booking_mode: BookingMode; has_own_pets: boolean | null };
  unitLabel: string;
  isVet: boolean;
  locked: boolean;
  /** Where to go after a successful save, so typed details are never lost by moving on. */
  nextHref?: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(saveDetails, initial);
  // Once per save: effects run again when you come back to this page, which would push you forward again.
  const handled = useRef<ListingFormState>(initial);
  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.ok && nextHref) router.push(nextHref);
  }, [state, nextHref, router]);
  const [mode, setMode] = useState<BookingMode>(listing.booking_mode);
  // Controlled fields: React clears uncontrolled forms after a submit, which would look like lost data.
  const [title, setTitle] = useState(listing.title);
  const [desc, setDesc] = useState(listing.description);
  const [price, setPrice] = useState(listing.price_cents != null ? String(listing.price_cents / 100) : "");
  const [ownPets, setOwnPets] = useState(listing.has_own_pets === null ? "" : listing.has_own_pets ? "yes" : "no");
  const [quals, setQuals] = useState(listing.qualifications);
  // Warn before a link (e.g. the step tabs) or closing the tab throws away typed details.
  const [edited, setEdited] = useState(false);
  const dirty = edited && !locked;
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]");
      if (a && !window.confirm(t.unsavedLeave)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, t.unsavedLeave]);
  return (
    <form action={action} onSubmit={() => setEdited(false)} onChange={() => setEdited(true)} className="space-y-5">
      <input type="hidden" name="listing_id" value={listing.id} />
      <fieldset disabled={locked} className="space-y-5 disabled:opacity-60">
        <Field label={t.titleLabel} hint={t.titleHint}>
          <Input name="title" required minLength={5} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t.description} hint={`${t.descriptionHint} (${desc.trim().length}/5000)`}>
          <textarea name="description" rows={7} maxLength={5000} value={desc} onChange={(e) => setDesc(e.target.value)} className={inputClass} />
        </Field>
        <Field label={t.price} hint={t.priceHint.replace("{unit}", unitLabel)}>
          <div className="relative max-w-48">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-navy">€</span>
            <Input
              name="price"
              inputMode="decimal"
              pattern="^\d{1,5}([.,]\d{1,2})?$"
              placeholder="20"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="pl-9"
            />
          </div>
        </Field>
        <Field label={t.qualifications} hint={t.qualificationsHint}>
          <textarea name="qualifications" rows={4} maxLength={2000} value={quals} onChange={(e) => setQuals(e.target.value)} className={inputClass} />
        </Field>
        {!isVet && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-navy">{t.ownPets}</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {(["no", "yes"] as const).map((v) => (
                <label key={v} className="flex cursor-pointer items-center gap-2 py-1">
                  <input type="radio" name="has_own_pets" value={v} required checked={ownPets === v} onChange={() => setOwnPets(v)} className="h-5 w-5 accent-mint-600" />
                  {t.ownPetsOptions[v]}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{t.ownPetsHint}</p>
          </fieldset>
        )}
        {isVet && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-navy">{t.bookingMode}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["request_and_pay", "enquiry_only"] as const).map((m) => (
                <label key={m} className={`cursor-pointer rounded-2xl border-2 p-4 ${mode === m ? "border-mint-600 bg-mint-100" : "border-cream-200 bg-white"}`}>
                  <input type="radio" name="booking_mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                  <span className="block font-bold text-navy">{t.bookingModes[m].name}</span>
                  <span className="block text-xs text-muted">{t.bookingModes[m].text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Status t={t} state={state} />
        <SubmitButton>{nextHref ? t.saveNext : t.save}</SubmitButton>
      </fieldset>
    </form>
  );
}

// ---------- Step 2: photos ----------
export function PhotoManager({
  t,
  listingId,
  userId,
  photos,
  locked,
}: {
  t: F;
  listingId: string;
  userId: string;
  photos: { id: string; storage_path: string }[];
  locked: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const room = MAX_PHOTOS - photos.length;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    const supabase = createBrowserSupabase();
    for (const file of Array.from(files).slice(0, room)) {
      try {
        const blob = await resizeImage(file);
        const path = `${userId}/${listingId}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage.from("listing-photos").upload(path, blob, { contentType: "image/jpeg" });
        if (upErr) throw upErr;
        const res = await addPhoto(listingId, path);
        if (res.error) throw new Error(res.error);
      } catch {
        setError(t.photoError);
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  const act = (fn: () => Promise<ListingFormState>) => start(async () => { await fn(); router.refresh(); });

  return (
    <div className="space-y-5">
      <p className="text-muted">{t.photosIntro}</p>
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-cream-200">
              <div className="relative aspect-[4/3]">
                <Image src={photoUrl(p.storage_path)} alt="" fill sizes="(max-width: 640px) 50vw, 240px" className="object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-navy px-2 py-0.5 text-xs font-bold text-white">{t.cover}</span>}
              </div>
              {!locked && (
                <div className="flex justify-between gap-2 p-2 text-xs font-semibold">
                  {i > 0 ? (
                    <button type="button" disabled={pending} onClick={() => act(() => makeCoverPhoto(listingId, p.id))} className="text-navy underline">{t.makeCover}</button>
                  ) : <span />}
                  <button type="button" disabled={pending} onClick={() => act(() => removePhoto(listingId, p.id))} className="text-red-700 underline">{t.remove}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {!locked && (room > 0 ? (
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700 ${busy ? "opacity-60" : ""}`}>
          {busy ? t.uploading : `+ ${t.addPhotos}`}
          <input ref={input} type="file" accept="image/*" multiple disabled={busy} onChange={(e) => upload(e.target.files)} className="sr-only" />
        </label>
      ) : (
        <p className="text-sm text-muted">{t.maxPhotos}</p>
      ))}
    </div>
  );
}

// ---------- Step 3: location ----------
type Place = { display_name: string; lat: string; lon: string; address?: Record<string, string> };

/** "Germasogeia Municipality" + "Limassol District" → "Germasogeia, Limassol" */
const tidy = (s?: string) =>
  s?.replace(/\b(Municipality|Municiplaity|Community|District|Δήμος|Κοινότητα|Επαρχία)\b/gi, "").replace(/\s{2,}/g, " ").trim() || undefined;

function areaFromPlace(p: Place) {
  const a = p.address ?? {};
  const local = tidy(a.suburb || a.village || a.town || a.neighbourhood || a.city_district || a.municipality);
  const city = tidy(a.city || a.state_district || a.county || a.state);
  return [local, city].filter((x, i, arr) => x && arr.indexOf(x) === i).join(", ");
}

export function LocationPicker({
  t,
  listingId,
  initial: init,
  locked,
  nextHref,
}: {
  t: F;
  listingId: string;
  initial: { address: string; area: string; lat: number | null; lng: number | null };
  locked: boolean;
  nextHref?: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState(init.address);
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [address, setAddress] = useState(init.address);
  const [area, setArea] = useState(init.area);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(init.lat != null && init.lng != null ? { lat: init.lat, lng: init.lng } : null);
  const [state, setState] = useState<ListingFormState>({});
  const [saving, start] = useTransition();

  async function search() {
    if (q.trim().length < 3) return;
    setSearching(true);
    try {
      // OpenStreetMap search, limited to Cyprus. Only runs when the user presses Search (fair-use policy).
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=cy&accept-language=en&q=${encodeURIComponent(q.trim())}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      setResults(res.ok ? ((await res.json()) as Place[]) : []);
    } catch {
      setResults([]);
    }
    setSearching(false);
  }

  function choose(p: Place) {
    setPos({ lat: Number(p.lat), lng: Number(p.lon) });
    setAddress(p.display_name);
    const a = areaFromPlace(p);
    if (a) setArea(a);
    setResults(null);
  }

  return (
    <div className="space-y-5">
      <p className="text-muted">{t.locationIntro}</p>
      <fieldset disabled={locked} className="space-y-5 disabled:opacity-60">
        <Field label={t.addressSearch}>
          <div className="flex gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} placeholder={t.addressPlaceholder} />
            <button type="button" onClick={search} disabled={searching} className="shrink-0 rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60">
              {searching ? "…" : t.search}
            </button>
          </div>
        </Field>
        {results && (
          <ul className="divide-y divide-cream-200 overflow-hidden rounded-xl bg-white ring-1 ring-cream-200">
            {results.length === 0 && <li className="p-3 text-sm text-muted">{t.noResults}</li>}
            {results.map((r) => (
              <li key={`${r.lat},${r.lon}`}>
                <button type="button" onClick={() => choose(r)} className="w-full p-3 text-left text-sm hover:bg-cream">{r.display_name}</button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <MapView lat={pos?.lat} lng={pos?.lng} onMove={locked ? undefined : (lat, lng) => setPos({ lat, lng })} />
          <p className="mt-2 text-xs text-muted">{t.dragHint}</p>
        </div>
        <Field label={t.areaLabel} hint={t.areaHint}>
          <Input value={area} onChange={(e) => setArea(e.target.value)} maxLength={80} />
        </Field>
        <Status t={t} state={state} />
        <button
          type="button"
          disabled={!pos || area.trim().length < 2 || saving}
          onClick={() =>
            start(async () => {
              const res = await saveLocation(listingId, { address: address || q, area, lat: pos!.lat, lng: pos!.lng });
              setState(res);
              if (res.ok) {
                if (nextHref) router.push(nextHref);
                else router.refresh();
              }
            })
          }
          className="rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700 disabled:opacity-50"
        >
          {saving ? "…" : nextHref ? t.saveNext : t.save}
        </button>
      </fieldset>
    </div>
  );
}

// ---------- Step 4: availability ----------
export function AvailabilityEditor({
  t,
  listingId,
  weekdaysLong,
  calendarLabels,
  initial: init,
  locale,
  locked,
  nextHref,
}: {
  t: F;
  listingId: string;
  weekdaysLong: string[];
  calendarLabels: CalendarLabels;
  initial: { weekdays: number[]; capacity: number; exceptions: { date: string; status: "open" | "blocked" }[] };
  locale: string;
  locked: boolean;
  nextHref?: string;
}) {
  const router = useRouter();
  const [weekdays, setWeekdays] = useState<number[]>(init.weekdays);
  const [capacity, setCapacity] = useState(init.capacity);
  const [exceptions, setExceptions] = useState(() => new Map(init.exceptions.map((e) => [e.date, e.status] as const)));
  const original = useMemo(() => new Map(init.exceptions.map((e) => [e.date, e.status] as const)), [init.exceptions]);
  const [state, setState] = useState<ListingFormState>({});
  const [saving, start] = useTransition();

  function toggleDay(iso: string, open: boolean) {
    if (locked) return;
    const [y, m, d] = iso.split("-").map(Number);
    const usual = weekdays.includes(new Date(y, m - 1, d).getDay());
    const next = new Map(exceptions);
    const wantOpen = !open;
    if (wantOpen === usual) next.delete(iso);
    else next.set(iso, wantOpen ? "open" : "blocked");
    setExceptions(next);
    setState({});
  }

  function save() {
    const dates = new Set([...original.keys(), ...exceptions.keys()]);
    const changes = [...dates]
      .filter((d) => original.get(d) !== exceptions.get(d))
      .map((date) => ({ date, status: exceptions.get(date) ?? null }));
    start(async () => {
      const res = await saveAvailability(listingId, { weekdays, capacity, changes });
      setState(res);
      if (res.ok) {
        if (nextHref) router.push(nextHref);
        else router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <p className="text-muted">{t.availabilityIntro}</p>
      <fieldset disabled={locked} className="space-y-6 disabled:opacity-60">
        <div>
          <p className="mb-2 text-sm font-semibold text-navy">{t.usualDays}</p>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const on = weekdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => { setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d]); setState({}); }}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-navy ring-cream-200"}`}
                >
                  {weekdaysLong[d].slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
        <Field label={t.capacity} hint={t.capacityHint}>
          <Input type="number" min={1} max={20} value={capacity} onChange={(e) => setCapacity(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="max-w-28" />
        </Field>
        <div className="max-w-sm rounded-2xl bg-white p-4 ring-1 ring-cream-200">
          <MonthCalendar weekdays={weekdays} exceptions={exceptions} labels={calendarLabels} locale={locale} onToggle={locked ? undefined : toggleDay} />
        </div>
        <Status t={t} state={state} />
        <button type="button" onClick={save} disabled={saving} className="rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700 disabled:opacity-50">
          {saving ? "…" : nextHref ? t.saveNext : t.save}
        </button>
      </fieldset>
    </div>
  );
}

// ---------- Step 5: ID + submit ----------
export function IdDocumentUpload({ t, userId }: { t: F; userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const isPdf = file.type === "application/pdf";
      const body: Blob = isPdf ? file : await resizeImage(file, 2000, 0.9);
      const path = `${userId}/${crypto.randomUUID()}.${isPdf ? "pdf" : "jpg"}`;
      const supabase = createBrowserSupabase();
      const { error: upErr } = await supabase.storage.from("id-documents").upload(path, body, { contentType: isPdf ? "application/pdf" : "image/jpeg" });
      if (upErr) throw upErr;
      const res = await recordIdDocument(path);
      if (res.error) throw new Error(res.error);
      router.refresh();
    } catch {
      setError(true);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      {error && <Alert kind="error">{t.errors.generic}</Alert>}
      <label className={`inline-flex cursor-pointer items-center gap-2 rounded-full border-2 border-navy px-5 py-2.5 font-bold text-navy hover:bg-cream ${busy ? "opacity-60" : ""}`}>
        {busy ? t.uploading : t.idUpload}
        <input type="file" accept="image/*,application/pdf" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} className="sr-only" />
      </label>
    </div>
  );
}

export function SubmitForm({ t, listingId, canSubmit }: { t: F; listingId: string; canSubmit: boolean }) {
  const [state, action] = useActionState(submitForReview, initial);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  if (state.ok) return <Alert kind="success">{t.submitted}</Alert>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="listing_id" value={listingId} />
      {state.error && <Alert kind="error">{t.errors[state.error]}</Alert>}
      <button type="submit" disabled={!canSubmit} className="rounded-full bg-mint px-6 py-3 font-bold text-navy hover:bg-mint-600 disabled:cursor-not-allowed disabled:opacity-50">
        {t.submit}
      </button>
    </form>
  );
}

// ---------- Pet care questionnaire ----------
export function QuestionnaireForm({ t, answers }: { t: F; answers: Partial<QuestionnaireAnswers> | null }) {
  const [state, action] = useActionState(saveQuestionnaire, initial);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  const q = t.quiz;
  const a = answers ?? {};
  const area = (name: "ownPets" | "emergency" | "difficult" | "firstAid", label: string, required: boolean) => (
    <Field label={label}>
      <textarea name={name} required={required} minLength={required ? MIN_ANSWER : undefined} maxLength={2000} rows={3} defaultValue={a[name] ?? ""} className={inputClass} />
    </Field>
  );
  return (
    <form action={action} className="space-y-5">
      {answers && <Alert kind="success">{q.done}</Alert>}
      <Field label={q.experience}>
        <select name="experience" required defaultValue={a.experience ?? ""} className={inputClass}>
          <option value="" disabled>—</option>
          {EXPERIENCE.map((e) => <option key={e} value={e}>{q.experienceOptions[e]}</option>)}
        </select>
      </Field>
      <fieldset>
        <legend className="mb-1.5 block text-sm font-semibold text-navy">{q.animals}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ANIMALS.map((x) => (
            <label key={x} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="animals" value={x} defaultChecked={a.animals?.includes(x)} className="h-4 w-4 accent-mint-600" />
              {q.animalOptions[x]}
            </label>
          ))}
        </div>
      </fieldset>
      {area("ownPets", q.ownPets, false)}
      {area("emergency", q.emergency, true)}
      {area("difficult", q.difficult, true)}
      {area("firstAid", q.firstAid, false)}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="agree" required defaultChecked={!!a.agree} className="mt-0.5 h-5 w-5 accent-mint-600" />
        <span>{q.agree}</span>
      </label>
      <Status t={t} state={state} okText={q.saved} />
      <SubmitButton>{q.save}</SubmitButton>
    </form>
  );
}
