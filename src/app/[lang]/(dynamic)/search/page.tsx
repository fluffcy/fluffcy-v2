import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { SERVICE_TYPES } from "@/lib/services";
import { formatEuro, photoUrl, unitFor } from "@/lib/listings";
import { DISTRICTS, PET_FILTERS, SORTS, hasPetAnswers, nearestFirst, parseFilters, parseNear, searchListings } from "@/lib/search";
import { SearchFilters } from "@/components/search/SearchFilters";
import { SearchResults, type ResultCard } from "@/components/search/SearchResults";

// Results depend on the URL (?service=…), so the page renders per request; the data itself is cached.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.search.title, description: t.meta.description };
}

export default async function SearchPage({ searchParams }: PageProps<"/[lang]/search">) {
  const { t, locale, href } = await getI18n();
  const sp = await searchParams;
  const filters = parseFilters(sp);
  // A chosen price order wins over "nearest first".
  const near = filters.sort === "newest" ? parseNear(sp) : undefined;
  const [found, petAnswers] = await Promise.all([searchListings(filters), hasPetAnswers()]);
  const results = near ? nearestFirst(found, near) : found;
  const s = t.search;

  /** Link for a town button. Tapping the chosen town again turns it off. */
  const nearHref = (d: string) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && !["near", "district", "bbox", "sort"].includes(k)) next.set(k, v);
    if (d !== near) next.set("near", d);
    return `${href("/search")}${next.size ? `?${next}` : ""}`;
  };

  const cards: ResultCard[] = results.map((r) => {
    const service = SERVICE_TYPES.find((x) => x.code === r.service_type)!;
    const price = formatEuro(r.price_cents, locale);
    return {
      id: r.id,
      href: href(`/listings/${r.id}`),
      title: r.title,
      serviceName: t.services[r.service_type].name,
      icon: service.icon,
      area: r.area ?? "",
      priceLabel: price,
      unitLabel: t.units[unitFor(r.service_type)],
      cover: r.cover ? photoUrl(r.cover) : null,
      enquiry: r.booking_mode === "enquiry_only",
      lat: r.lat_public,
      lng: r.lng_public,
      pinLabel: price,
      rating: r.avg_rating,
      reviewCount: r.review_count,
    };
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <div className="space-y-3">
        <h1 className="text-2xl font-extrabold text-navy sm:text-3xl">{s.title}</h1>
        <p className="text-sm text-ink">
          <span aria-hidden="true">🛡️ </span>{s.trust}{" "}
          <Link href={href("/safety")} className="font-semibold text-navy underline">{s.trustLink}</Link>
        </p>
      </div>
      <nav aria-label={s.near}>
        <p className="mb-2 text-sm font-bold text-navy">{s.near}</p>
        <div className="flex flex-wrap gap-2">
          {DISTRICTS.map((d) => (
            <Link
              key={d}
              href={nearHref(d)}
              replace
              scroll={false}
              rel="nofollow"
              aria-current={d === near ? "true" : undefined}
              className={`rounded-full px-4 py-2 text-sm font-bold ${d === near ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200 hover:bg-mint-100"}`}
            >
              {t.districts[d]}
            </Link>
          ))}
        </div>
      </nav>
      <SearchFilters
        labels={{
          service: s.service, anyService: s.anyService, district: s.district, anyDistrict: s.anyDistrict,
          area: s.area, areaPlaceholder: s.areaPlaceholder, priceMin: s.priceMin, priceMax: s.priceMax,
          sort: s.sort, ownPets: s.ownPets, anyOwnPets: s.anyOwnPets, clear: s.clear, apply: s.apply, filters: s.filters,
        }}
        services={SERVICE_TYPES.map((x) => ({ value: x.code, label: `${x.icon} ${t.services[x.code].name}` }))}
        districts={DISTRICTS.map((d) => ({ value: d, label: t.districts[d] }))}
        ownPets={petAnswers || filters.ownPets ? PET_FILTERS.map((p) => ({ value: p, label: s.ownPetsOptions[p] })) : []}
        sorts={SORTS.map((x) => ({ value: x, label: s.sortOptions[x] }))}
      />
      <SearchResults
        results={cards}
        bbox={filters.bbox}
        labels={{
          count: cards.length === 1 ? s.resultsOne : s.resultsMany.replace("{n}", String(cards.length)),
          none: s.none, noneHint: s.noneHint, showList: s.showList, showMap: s.showMap,
          searchArea: s.searchArea, inMapArea: s.inMapArea, clearMapArea: s.clearMapArea,
          view: s.view, feeNote: s.feeNote, enquiry: s.enquiry,
        }}
      />
    </div>
  );
}
