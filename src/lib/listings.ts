// Shared listing helpers (safe for both server and browser code).
import { SERVICE_TYPES, type ServiceCode } from "./services";

export type ListingStatus = "draft" | "pending_review" | "published" | "rejected" | "closed";
export type BookingMode = "request_and_pay" | "enquiry_only";
export type PriceUnit = (typeof SERVICE_TYPES)[number]["unit"];

export type Listing = {
  id: string;
  provider_id: string;
  service_type: ServiceCode;
  title: string;
  description: string;
  qualifications: string;
  price_cents: number | null;
  booking_mode: BookingMode;
  area: string | null;
  lat_public: number | null;
  lng_public: number | null;
  default_weekdays: number[];
  daily_capacity: number;
  /** Carer has pets at home; null = not answered yet (or a vet) */
  has_own_pets: boolean | null;
  status: ListingStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  created_at: string;
};

export const LISTING_COLUMNS =
  "id, provider_id, service_type, title, description, qualifications, price_cents, booking_mode, area, lat_public, lng_public, default_weekdays, daily_capacity, has_own_pets, status, rejection_reason, submitted_at, created_at";

export const MAX_PHOTOS = 10;
export const MIN_DESCRIPTION = 50;
export const SERVICE_FEE_PCT = 7; // shown to owners; real value lives in settings (M6)

/** Rough bounding box of Cyprus (also enforced in the database). */
export const CYPRUS = { minLat: 34.4, maxLat: 35.8, minLng: 32.2, maxLng: 34.7, center: [35.05, 33.2] as [number, number] };

export function inCyprus(lat: number, lng: number) {
  return lat >= CYPRUS.minLat && lat <= CYPRUS.maxLat && lng >= CYPRUS.minLng && lng <= CYPRUS.maxLng;
}

/** Public coordinates are rounded to ~500 m so the exact home address is never exposed. */
export function roundForPublic(n: number) {
  return Math.round(n * 200) / 200;
}

export function unitFor(service: ServiceCode): PriceUnit {
  return SERVICE_TYPES.find((s) => s.code === service)!.unit;
}

export function formatEuro(cents: number | null | undefined, locale = "en") {
  if (cents == null) return "—";
  return new Intl.NumberFormat(locale === "en" ? "en-IE" : locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function photoUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-photos/${path}`;
}

// ---------- Availability ----------
export type AvailabilityException = { date: string; status: "open" | "blocked" };

/** "YYYY-MM-DD" in local calendar terms (no timezone shifts). */
export function isoDate(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function isAvailable(dateIso: string, weekdays: number[], exceptions: Map<string, "open" | "blocked">) {
  const ex = exceptions.get(dateIso);
  if (ex) return ex === "open";
  const [y, m, d] = dateIso.split("-").map(Number);
  return weekdays.includes(new Date(y, m - 1, d).getDay());
}

/** Which checklist items are complete before a listing can be submitted for review. */
export function listingChecklist(
  l: Pick<Listing, "title" | "description" | "price_cents" | "lat_public" | "default_weekdays">,
  photoCount: number,
  hasIdDoc: boolean,
  /** null = not needed for this account (vets). */
  questionnaire: boolean | null = null,
): Partial<Record<"title" | "description" | "price" | "photos" | "location" | "availability" | "id" | "questionnaire", boolean>> {
  return {
    title: l.title.trim().length >= 5,
    description: l.description.trim().length >= MIN_DESCRIPTION,
    price: (l.price_cents ?? 0) >= 100,
    photos: photoCount > 0,
    location: l.lat_public != null,
    availability: (l.default_weekdays ?? []).length > 0,
    ...(questionnaire === null ? {} : { questionnaire }),
    id: hasIdDoc,
  };
}
