"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { SearchMap } from "@/components/map/SearchMap";
import { Stars } from "@/components/reviews/Stars";
import type { MapPin } from "@/components/map/SearchMapInner";

export type ResultCard = {
  id: string;
  href: string;
  title: string;
  serviceName: string;
  icon: string;
  area: string;
  priceLabel: string;
  unitLabel: string;
  cover: string | null;
  enquiry: boolean;
  lat: number | null;
  lng: number | null;
  pinLabel: string;
  rating: number | null;
  reviewCount: number;
};

export type ResultLabels = {
  count: string;
  none: string;
  noneHint: string;
  showList: string;
  showMap: string;
  searchArea: string;
  inMapArea: string;
  clearMapArea: string;
  view: string;
  feeNote: string;
  enquiry: string;
};

/** List + map. Desktop: side by side. Phone: switch between List and Map. */
export function SearchResults({
  results,
  labels,
  bbox,
}: {
  results: ResultCard[];
  labels: ResultLabels;
  bbox?: [number, number, number, number];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [hovered, setHovered] = useState<string | null>(null);
  const isDesktop = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );

  const pins: MapPin[] = results
    .filter((r) => r.lat != null && r.lng != null)
    .map((r) => ({ id: r.id, lat: r.lat!, lng: r.lng!, label: r.pinLabel, title: r.title, href: r.href, area: r.area }));

  function setBbox(b: [number, number, number, number] | null) {
    const next = new URLSearchParams(sp.toString());
    if (b) {
      next.set("bbox", b.join(","));
      next.delete("district");
    } else next.delete("bbox");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-navy">{labels.count}</p>
        <div className="flex rounded-full bg-white p-1 ring-1 ring-cream-200 lg:hidden">
          {(["list", "map"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setMobileView(v)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${mobileView === v ? "bg-navy text-white" : "text-navy"}`}
            >
              {v === "list" ? labels.showList : labels.showMap}
            </button>
          ))}
        </div>
      </div>
      {bbox && (
        <p className="mb-4 text-sm text-muted">
          {labels.inMapArea}{" "}
          <button type="button" onClick={() => setBbox(null)} className="font-semibold text-navy underline">{labels.clearMapArea}</button>
        </p>
      )}

      {/* grid-cols-1 keeps the column as wide as the phone; without it one long title stretches every card. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={mobileView === "map" ? "hidden lg:block" : ""}>
          {results.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-cream-200">
              <p className="text-5xl" aria-hidden="true">🐾</p>
              <p className="mt-4 font-bold text-navy">{labels.none}</p>
              <p className="mt-1 text-sm text-muted">{labels.noneHint}</p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {results.map((r) => (
                <li key={r.id} onMouseEnter={() => setHovered(r.id)} onMouseLeave={() => setHovered(null)}>
                  <Link href={r.href} className="group block overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-cream-200 transition hover:-translate-y-0.5 hover:shadow-md">
                    <div className="relative aspect-[4/3] bg-cream-200">
                      {r.cover ? (
                        <Image src={r.cover} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-5xl" aria-hidden="true">{r.icon}</span>
                      )}
                      <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-navy">{r.icon} {r.serviceName}</span>
                    </div>
                    <div className="p-4">
                      <h3 className="truncate font-bold text-navy group-hover:text-mint-600">{r.title}</h3>
                      {r.area && <p className="truncate text-sm text-muted">📍 {r.area}</p>}
                      {r.rating != null && <div className="mt-1"><Stars rating={r.rating} count={r.reviewCount} /></div>}
                      <p className="mt-2 text-navy">
                        <span className="text-lg font-extrabold">{r.priceLabel}</span>{" "}
                        <span className="text-sm text-muted">{r.unitLabel}</span>
                        {r.enquiry && <span className="ml-2 rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-muted">{labels.enquiry}</span>}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {results.length > 0 && <p className="mt-4 text-xs text-muted">{labels.feeNote}</p>}
        </div>

        <div className={`${mobileView === "list" ? "hidden lg:block" : ""} lg:sticky lg:top-20 lg:self-start`}>
          <div className="h-[70vh] overflow-hidden rounded-3xl ring-1 ring-cream-200 lg:h-[calc(100vh-7rem)]">
            {/* A Leaflet map created while hidden draws wrongly, so only mount it when it's on screen. */}
            {(isDesktop || mobileView === "map") && (
              <SearchMap pins={pins} activeId={hovered} bbox={bbox} labels={{ searchArea: labels.searchArea, view: labels.view }} onSearchArea={setBbox} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
