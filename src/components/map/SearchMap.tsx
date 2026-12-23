"use client";

import dynamic from "next/dynamic";
import type { SearchMapProps } from "./SearchMapInner";
import { useMapKey } from "./useMapKey";

const Inner = dynamic<SearchMapProps>(() => import("./SearchMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream-200" />,
});

/** Search results map (Leaflet), loaded only in the browser. */
export function SearchMap(props: SearchMapProps) {
  return <Inner key={useMapKey()} {...props} />;
}
