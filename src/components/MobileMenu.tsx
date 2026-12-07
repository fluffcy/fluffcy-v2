"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Phone menu: a <details> dropdown that closes after navigating or tapping an item. */
export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  return (
    <details ref={ref} className="group relative md:hidden">
      <summary className="flex cursor-pointer list-none items-center rounded-full border border-navy/20 px-3 py-2 text-sm font-semibold text-navy [&::-webkit-details-marker]:hidden">
        {label}
      </summary>
      <div
        className="absolute right-0 mt-2 w-56 rounded-2xl border border-cream-200 bg-white p-2 shadow-lg"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a,button") && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
