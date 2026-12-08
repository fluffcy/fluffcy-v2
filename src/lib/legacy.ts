// Never match a path the new site uses itself (/signup/check-email, /reset-password, /inbox/<id>, /account…).
// Old Sharetribe addresses (fluffcy.com before the move) → the matching new pages,
// so Google results, shared links and ads keep working. Used by src/proxy.ts.

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SERVICE: Record<string, string> = { "Home-Visit": "pet_sitting", "Pet-Sitting": "pet_sitting", "Dog-Walking": "dog_walking" };
const DISTRICTS = ["Nicosia", "Limassol", "Larnaca", "Paphos", "Famagusta"];

const STATIC: [RegExp, string][] = [
  [/^\/p\/about\/?$/, "/about"],
  [/^\/p\/how-it-works\/?$/, "/how-it-works"],
  [/^\/p\/[^/]+\/?$/, "/"],
  [/^\/privacy-policy\/?$/, "/privacy"],
  [/^\/terms-of-service\/?$/, "/terms"],
  [/^\/signup\/(?!check-email\/?$).+$/, "/signup"],
  [/^\/login\/.+$/, "/login"],
  [/^\/recover-password\/?$/, "/forgot-password"],
  [/^\/verify-email\/?$/, "/login"],
  [/^\/inbox\/(orders|sales)\/?$/, "/inbox"],
  [/^\/(order|sale)\/.+$/, "/bookings"],
  [/^\/listings\/?$/, "/dashboard"],
  [/^\/l\/new\/?$/, "/dashboard/listings/new"],
  [/^\/(profile-settings|account\/.+)$/, "/account"],
  [/^\/favorites\/?$/, "/search"],
];

export type LegacyTarget = { redirect: string } | { lookup: "listing" | "user"; id: string };

export function legacyTarget(pathname: string, search: URLSearchParams): LegacyTarget | null {
  if (pathname === "/s" || pathname.startsWith("/s/")) {
    const q = new URLSearchParams();
    const service = SERVICE[search.get("pub_listingType") ?? search.get("pub_categoryLevel1") ?? ""];
    if (service) q.set("service", service);
    const address = (search.get("address") ?? "").toLowerCase();
    const district = DISTRICTS.find((d) => address.includes(d.toLowerCase()));
    if (district) q.set("district", district);
    return { redirect: `/search${q.size ? `?${q}` : ""}` };
  }
  // /l/<id>, /l/<slug>/<id>, and edit/checkout sub-pages of a listing
  const listing = pathname.match(new RegExp(`^/l/(?:[^/]+/)?(${UUID})(/.*)?$`, "i"));
  if (listing) return listing[2] && listing[2] !== "/" ? { redirect: "/dashboard" } : { lookup: "listing", id: listing[1].toLowerCase() };
  const user = pathname.match(new RegExp(`^/u/(${UUID})(/.*)?$`, "i"));
  if (user) return { lookup: "user", id: user[1].toLowerCase() };
  for (const [re, to] of STATIC) if (re.test(pathname)) return { redirect: to };
  return null;
}
