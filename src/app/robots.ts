import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/stripe";

// Private, logged-in pages (in every language) are kept out of search results.
const PRIVATE = ["/api/", "/admin", "/dashboard", "/account", "/inbox", "/bookings", "/pets", "/reset-password", "/confirm", "/forgot-password"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: PRIVATE.flatMap((p) => (p === "/api/" ? [p] : [p, `/el${p}`, `/ru${p}`])),
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
