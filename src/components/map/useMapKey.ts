"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Next.js keeps the page you leave alive but hidden. Leaflet's map is destroyed while hidden and
 * can't be reused, so coming back crashed the page. Changing the key on hide gives a fresh map.
 */
export function useMapKey() {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((k) => k + 1), []);
  return key;
}
