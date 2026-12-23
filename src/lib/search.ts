import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { SERVICE_TYPES, type ServiceCode } from "@/lib/services";
import { CYPRUS } from "@/lib/listings";

export const DISTRICTS = ["Nicosia", "Limassol", "Larnaca", "Paphos", "Famagusta"] as const;
export const SORTS = ["newest", "price_asc", "price_desc"] as const;
export type Sort = (typeof SORTS)[number];

export const PET_FILTERS = ["no", "yes"] as const;

export type SearchFilters = {
  service?: ServiceCode;
  district?: (typeof DISTRICTS)[number];
  area?: string;
  priceMin?: number; // cents
  priceMax?: number; // cents
  /** Does the sitter have pets of their own? */
  ownPets?: (typeof PET_FILTERS)[number];
  sort: Sort;
  /** Map area: [south, west, north, east] */
  bbox?: [number, number, number, number];
};

export type SearchResult = {
  id: string;
  title: string;
  service_type: ServiceCode;
  price_cents: number | null;
  area: string | null;
  lat_public: number | null;
  lng_public: number | null;
  booking_mode: "request_and_pay" | "enquiry_only";
  cover: string | null;
  avg_rating: number | null;
  review_count: number;
};

/** Turn ?service=…&district=… into safe, validated filters. Anything unexpected is ignored. */
export function parseFilters(sp: Record<string, string | string[] | undefined>): SearchFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const euros = (k: string) => {
    const n = Number(one(k).replace(",", "."));
    return one(k) && Number.isFinite(n) && n >= 0 && n <= 10000 ? Math.round(n * 100) : undefined;
  };
  const service = SERVICE_TYPES.some((s) => s.code === one("service")) ? (one("service") as ServiceCode) : undefined;
  const district = DISTRICTS.find((d) => d.toLowerCase() === one("district").toLowerCase());
  const area = one("area").slice(0, 60) || undefined;
  const sort = (SORTS as readonly string[]).includes(one("sort")) ? (one("sort") as Sort) : "newest";
  const ownPets = PET_FILTERS.find((p) => p === one("own_pets"));
  const b = one("bbox").split(",").map(Number);
  const bbox =
    b.length === 4 && b.every(Number.isFinite) && b[0] < b[2] && b[1] < b[3]
      ? ([
          Math.max(b[0], CYPRUS.minLat - 1),
          Math.max(b[1], CYPRUS.minLng - 1),
          Math.min(b[2], CYPRUS.maxLat + 1),
          Math.min(b[3], CYPRUS.maxLng + 1),
        ] as [number, number, number, number])
      : undefined;
  return { service, district, area, priceMin: euros("price_min"), priceMax: euros("price_max"), ownPets, sort, bbox };
}

/** Escape % and _ so typed text is matched literally. */
const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** The "own pets" filter only appears once at least one carer has answered, so it never leads to an empty page. */
export async function hasPetAnswers(): Promise<boolean> {
  "use cache";
  cacheTag("listings");
  cacheLife("minutes");
  const { data } = await createPublicClient().from("listings").select("id").eq("status", "published").not("has_own_pets", "is", null).limit(1);
  return !!data?.length;
}

/**
 * Published listings matching the filters. Cached for a few minutes and refreshed
 * immediately whenever a listing is approved, paused or sent back (tag "listings").
 */
export async function searchListings(f: SearchFilters): Promise<SearchResult[]> {
  "use cache";
  cacheTag("listings");
  cacheLife("minutes");

  const supabase = createPublicClient();
  let q = supabase
    .from("listings")
    .select("id, title, service_type, price_cents, area, lat_public, lng_public, booking_mode, listing_photos(storage_path, position)")
    .eq("status", "published");

  if (f.service) q = q.eq("service_type", f.service);
  if (f.district) q = q.ilike("area", like(f.district));
  if (f.area) q = q.ilike("area", like(f.area));
  if (f.priceMin != null) q = q.gte("price_cents", f.priceMin);
  if (f.priceMax != null) q = q.lte("price_cents", f.priceMax);
  if (f.ownPets) q = q.eq("has_own_pets", f.ownPets === "yes");
  if (f.bbox) {
    const [s, w, n, e] = f.bbox;
    q = q.gte("lat_public", s).lte("lat_public", n).gte("lng_public", w).lte("lng_public", e);
  }
  q =
    f.sort === "price_asc"
      ? q.order("price_cents", { ascending: true, nullsFirst: false })
      : f.sort === "price_desc"
        ? q.order("price_cents", { ascending: false, nullsFirst: false })
        : q.order("reviewed_at", { ascending: false, nullsFirst: false });

  const { data, error } = await q
    .order("position", { referencedTable: "listing_photos" })
    .limit(1, { referencedTable: "listing_photos" })
    .limit(100);
  if (error) throw new Error(`search failed: ${error.message}`);

  const ids = (data ?? []).map((l) => l.id);
  const { data: ratings } = ids.length ? await supabase.rpc("listing_ratings", { ids }) : { data: [] };
  const byId = new Map(((ratings ?? []) as { listing_id: string; avg_rating: number; review_count: number }[]).map((r) => [r.listing_id, r]));

  return (data ?? []).map(({ listing_photos, ...l }) => ({
    ...(l as Omit<SearchResult, "cover" | "avg_rating" | "review_count">),
    cover: listing_photos?.[0]?.storage_path ?? null,
    avg_rating: byId.has(l.id) ? Number(byId.get(l.id)!.avg_rating) : null,
    review_count: byId.get(l.id)?.review_count ?? 0,
  }));
}
