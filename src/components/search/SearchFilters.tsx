"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { inputClass } from "@/components/ui";

type Option = { value: string; label: string };

export type FilterLabels = {
  service: string;
  anyService: string;
  district: string;
  anyDistrict: string;
  area: string;
  areaPlaceholder: string;
  priceMin: string;
  priceMax: string;
  sort: string;
  ownPets: string;
  anyOwnPets: string;
  clear: string;
  apply: string;
  filters: string;
};

/** Filter bar: dropdowns update the results straight away; text/price fields on Search or Enter. */
export function SearchFilters({
  labels,
  services,
  districts,
  ownPets,
  sorts,
}: {
  labels: FilterLabels;
  services: Option[];
  districts: Option[];
  /** Empty = hide this filter */
  ownPets: Option[];
  sorts: Option[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState(sp.get("area") ?? "");
  const [min, setMin] = useState(sp.get("price_min") ?? "");
  const [max, setMax] = useState(sp.get("price_max") ?? "");

  function go(changes: Record<string, string>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  const applyText = () => go({ area: area.trim(), price_min: min.trim(), price_max: max.trim() });
  const select = (name: string, value: string, options: Option[], any?: string, label?: string) => (
    <label className="block">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
      <select value={value} onChange={(e) =>
          go({
            [name]: e.target.value,
            bbox: name === "district" ? "" : sp.get("bbox") ?? "",
            // Choosing an order replaces "nearest first".
            near: name === "sort" ? "" : sp.get("near") ?? "",
          })
        } className={`${inputClass} py-2.5`}>
        {any && <option value="">{any}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
  const active = ["service", "district", "area", "price_min", "price_max", "own_pets", "bbox"].filter((k) => sp.get(k)).length;

  return (
    <div className={`rounded-3xl bg-white p-4 shadow-sm ring-1 ring-cream-200 ${pending ? "opacity-70" : ""}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between font-bold text-navy md:hidden">
        <span>⚙️ {labels.filters}{active ? ` (${active})` : ""}</span>
        <span aria-hidden="true">{open ? "▲" : "▼"}</span>
      </button>
      <form
        onSubmit={(e) => { e.preventDefault(); applyText(); setOpen(false); }}
        className={`${open ? "mt-4 grid" : "hidden"} gap-3 md:mt-0 md:grid md:items-end ${ownPets.length ? "md:grid-cols-4 xl:grid-cols-[1.2fr_1fr_1.2fr_1.1fr_0.6fr_0.6fr_1fr_auto]" : "md:grid-cols-[1.2fr_1fr_1.2fr_0.6fr_0.6fr_1fr_auto]"}`}
      >
        {select("service", sp.get("service") ?? "", services, labels.anyService, labels.service)}
        {select("district", sp.get("district") ?? "", districts, labels.anyDistrict, labels.district)}
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">{labels.area}</span>
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder={labels.areaPlaceholder} maxLength={60} className={`${inputClass} py-2.5`} />
        </label>
        {ownPets.length > 0 && select("own_pets", sp.get("own_pets") ?? "", ownPets, labels.anyOwnPets, labels.ownPets)}
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">{labels.priceMin}</span>
          <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" placeholder="0" className={`${inputClass} py-2.5`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">{labels.priceMax}</span>
          <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" placeholder="—" className={`${inputClass} py-2.5`} />
        </label>
        {select("sort", sp.get("sort") ?? "newest", sorts, undefined, labels.sort)}
        <button type="submit" className="rounded-xl bg-navy px-5 py-2.5 font-bold text-white hover:bg-navy-700">{labels.apply}</button>
      </form>
      {active > 0 && (
        <div className={`${open ? "mt-3" : "hidden"} text-right md:mt-2 md:block`}>
          <button
            type="button"
            onClick={() => { setArea(""); setMin(""); setMax(""); start(() => router.replace(pathname, { scroll: false })); }}
            className="text-sm font-semibold text-navy underline"
          >
            {labels.clear}
          </button>
        </div>
      )}
    </div>
  );
}
