"use client";

import dynamic from "next/dynamic";
import type { SearchMapProps } from "./SearchMapInner";

/** Search results map (Leaflet), loaded only in the browser. */
export const SearchMap = dynamic<SearchMapProps>(() => import("./SearchMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream-200" />,
});
