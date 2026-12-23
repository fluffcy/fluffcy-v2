import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { locales, localePath, type Locale } from "@/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import { siteUrl } from "@/lib/stripe";

// Public pages, each in English, Greek and Russian, plus every published listing.
const PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/search", priority: 0.9, changeFrequency: "daily" },
  { path: "/how-it-works", priority: 0.7, changeFrequency: "monthly" },
  { path: "/safety", priority: 0.7, changeFrequency: "monthly" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/signup", priority: 0.6, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
];

const url = (locale: Locale, path: string) => `${siteUrl()}${localePath(locale, path)}`;

function entries(path: string, extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(locales.map((l) => [l, url(l, path)]));
  return locales.map((l) => ({ url: url(l, path), alternates: { languages }, ...extra }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheTag("listings");
  cacheLife("hours");

  const { data: listings } = await createPublicClient()
    .from("listings")
    .select("id, updated_at")
    .eq("status", "published");

  return [
    ...PAGES.flatMap((p) => entries(p.path, { priority: p.priority, changeFrequency: p.changeFrequency })),
    ...(listings ?? []).flatMap((l) =>
      entries(`/listings/${l.id}`, { lastModified: new Date(l.updated_at), priority: 0.8, changeFrequency: "weekly" }),
    ),
  ];
}
