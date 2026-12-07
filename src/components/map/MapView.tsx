"use client";

import dynamic from "next/dynamic";
import type { LeafletMapProps } from "./LeafletMap";

/** Leaflet map, loaded only in the browser. */
export const MapView = dynamic<LeafletMapProps>(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-[320px] w-full animate-pulse rounded-2xl bg-cream-200" />,
});
