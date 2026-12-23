"use client";

import dynamic from "next/dynamic";
import type { LeafletMapProps } from "./LeafletMap";
import { useMapKey } from "./useMapKey";

const Inner = dynamic<LeafletMapProps>(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-[320px] w-full animate-pulse rounded-2xl bg-cream-200" />,
});

/** Leaflet map, loaded only in the browser. */
export function MapView(props: LeafletMapProps) {
  return <Inner key={useMapKey()} {...props} />;
}
