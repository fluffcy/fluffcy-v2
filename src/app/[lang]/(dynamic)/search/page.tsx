import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { SERVICE_TYPES } from "@/lib/services";
import { formatEuro, photoUrl, unitFor } from "@/lib/listings";
import { DISTRICTS, PET_FILTERS, SORTS, hasPetAnswers, parseFilters, searchListings } from "@/lib/search";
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
  const filters = parseFilters(await searchParams);
  const [results, petAnswers] = await Promise.all([searchListings(filters), hasPetAnswers()]);
  const s = t.search;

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
      <h1 className="text-2xl font-extrabold text-navy sm:text-3xl">{s.title}</h1>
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
