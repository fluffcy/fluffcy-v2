/**
 * Sharetribe → Fluffcy import (M9).
 *
 * READ-ONLY against Sharetribe: this script only calls *.query endpoints of the Integration API.
 * It never creates, updates or deletes anything in the live Sharetribe marketplace.
 *
 *   npx tsx --env-file=.env.local scripts/import-sharetribe.ts --inspect   # field names + distinct values, no personal data
 *   npx tsx --env-file=.env.local scripts/import-sharetribe.ts --dry-run   # what would be imported (counts only)
 *   npx tsx --env-file=.env.local scripts/import-sharetribe.ts --apply     # write into the Supabase project in .env.local
 *
 * Safe to re-run: users match on profiles.sharetribe_user_id (or the same email), listings on
 * listings.sharetribe_listing_id. Already-imported rows are skipped.
 *
 * Passwords cannot be exported from Sharetribe. Imported users get a random password and receive a
 * "set your password" email at launch (M10) — this script sends NO emails.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharetribe = require("sharetribe-flex-integration-sdk");

// ---------- Mapping (fill in after running --inspect) ----------
// Sharetribe user type (profile.publicData.userType or similar) → Fluffcy role.
const USER_TYPE_MAP: Record<string, "owner" | "carer" | "vet"> = {
  provider: "carer",
  "Pet-owner": "owner",
};
// Sharetribe listing type / category (publicData) → Fluffcy service code.
const SERVICE_MAP: Record<string, "pet_sitting" | "dog_walking" | "grooming" | "boarding" | "pet_taxi" | "vet_services"> = {
  "Home-Visit": "pet_sitting",
  "Pet-Sitting": "pet_sitting", // becomes "boarding" when the pet stays at the carer's home / a pet hotel (below)
  "Dog-Walking": "dog_walking",
};
// Which publicData keys hold those values (first one found wins).
const USER_TYPE_KEYS = ["userType", "user_type", "accountType", "role"];
const SERVICE_KEYS = ["listingType"];

// ---------- Setup ----------
const mode = process.argv.includes("--apply") ? "apply" : process.argv.includes("--dry-run") ? "dry-run" : process.argv.includes("--inspect") ? "inspect" : null;
if (!mode) {
  console.log("Usage: --inspect | --dry-run | --apply");
  process.exit(1);
}
const need = (k: string) => {
  const v = process.env[k];
  if (!v) {
    console.error(`Missing ${k} in .env.local`);
    process.exit(1);
  }
  return v;
};

const st = sharetribe.createInstance({
  clientId: need("SHARETRIBE_CLIENT_ID"),
  clientSecret: need("SHARETRIBE_CLIENT_SECRET"),
  queryLimiter: sharetribe.util.createRateLimiter(sharetribe.util.prodQueryLimiterConfig),
});

type Json = Record<string, unknown>;
type StEntity = { id: { uuid: string }; type: string; attributes: Json; relationships?: Record<string, { data: unknown }> };

/** Pages through a Sharetribe query endpoint (read-only). */
async function fetchAll(endpoint: "users" | "listings", params: Json = {}) {
  const data: StEntity[] = [];
  const included = new Map<string, StEntity>();
  for (let page = 1; ; page++) {
    const res = await st[endpoint].query({ ...params, page, perPage: 100 });
    data.push(...res.data.data);
    for (const inc of res.data.included ?? []) included.set(`${inc.type}/${inc.id.uuid}`, inc);
    const total = res.data.meta?.totalPages ?? 1;
    if (page >= total) break;
  }
  return { data, included };
}

const firstKey = (obj: Json | undefined, keys: string[]) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (typeof v === "string" && v) return v;
    if (Array.isArray(v) && typeof v[0] === "string") return v[0];
  }
  return null;
};

// Cyprus bounds — same as src/lib/listings.ts.
const inCyprus = (lat: number, lng: number) => lat >= 34.4 && lat <= 35.8 && lng >= 32.2 && lng <= 34.7;
const roundForPublic = (n: number) => Math.round(n * 200) / 200;
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

// Area name ("Germasogeia, Limassol") from coordinates, same rules as the listing editor
// (src/components/listings/EditorForms.tsx). OpenStreetMap Nominatim allows 1 request per second.
const tidy = (s?: string) =>
  s?.replace(/\b(Municipality|Municiplaity|Community|District|Δήμος|Κοινότητα|Επαρχία)\b/gi, "").replace(/\s{2,}/g, " ").trim() || undefined;
async function areaFor(lat: number, lng: number) {
  await new Promise((r) => setTimeout(r, 1100));
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=en&lat=${lat}&lon=${lng}`, {
      headers: { "user-agent": "fluffcy-import/1.0" },
    });
    const a = ((await res.json()) as { address?: Record<string, string> }).address ?? {};
    const local = tidy(a.suburb || a.village || a.town || a.neighbourhood || a.city_district || a.municipality);
    const city = tidy(a.city || a.state_district || a.county || a.state);
    return [local, city].filter((x, i, arr) => x && arr.indexOf(x) === i).join(", ").slice(0, 80) || null;
  } catch {
    return null;
  }
}

// ---------- Inspect: structure only, no names/emails/phones ----------
function describe(label: string, objs: (Json | undefined)[]) {
  const counts = new Map<string, Map<string, number>>();
  for (const o of objs) {
    for (const [k, v] of Object.entries(o ?? {})) {
      const m = counts.get(k) ?? new Map<string, number>();
      // Only show values for short enum-like strings; everything else just its type.
      const shown = typeof v === "string" && v.length <= 40 && !v.includes("@") && !/\d{6,}/.test(v) ? `"${v}"` : Array.isArray(v) ? `array` : typeof v;
      m.set(shown, (m.get(shown) ?? 0) + 1);
      counts.set(k, m);
    }
  }
  console.log(`\n${label}`);
  for (const [k, m] of counts) {
    const vals = [...m.entries()].sort((a, b) => b[1] - a[1]);
    const enumy = vals.length <= 15;
    console.log(`  ${k}: ${enumy ? vals.map(([v, c]) => `${v}×${c}`).join(", ") : `${vals.length} distinct values`}`);
  }
}

async function main() {
  console.log(`Reading from Sharetribe (read-only)…`);
  const users = await fetchAll("users", { include: ["profileImage"] });
  const listings = await fetchAll("listings", {
    include: ["author", "images"],
    "fields.image": ["variants.scaled-xlarge", "variants.default"],
  });
  console.log(`Found ${users.data.length} users and ${listings.data.length} listings.`);

  if (mode === "inspect") {
    describe("User attributes", users.data.map((u) => Object.fromEntries(Object.keys(u.attributes).map((k) => [k, typeof u.attributes[k]]))));
    describe("User flags", users.data.map((u) => ({ banned: String(u.attributes.banned), deleted: String(u.attributes.deleted), emailVerified: String(u.attributes.emailVerified) })));
    const prof = (u: StEntity) => u.attributes.profile as Json | undefined;
    describe("profile.publicData", users.data.map((u) => prof(u)?.publicData as Json));
    describe("profile.protectedData (keys)", users.data.map((u) => Object.fromEntries(Object.keys((prof(u)?.protectedData as Json) ?? {}).map((k) => [k, "set"]))));
    describe("Listing state", listings.data.map((l) => ({ state: l.attributes.state as string, deleted: String(l.attributes.deleted), currency: (l.attributes.price as Json | null)?.currency as string })));
    describe("listing.publicData", listings.data.map((l) => l.attributes.publicData as Json));
    describe("listing.privateData (keys)", listings.data.map((l) => Object.fromEntries(Object.keys((l.attributes.privateData as Json) ?? {}).map((k) => [k, "set"]))));
    console.log("\nListing combinations (category | type | unit | accommodation | state | price cents)");
    listings.data.forEach((l) => {
      const pd = (l.attributes.publicData ?? {}) as Json;
      console.log("  " + [pd.categoryLevel1, pd.listingType, pd.unitType, pd.accommodation_type, l.attributes.state, (l.attributes.price as Json | null)?.amount].join(" | "));
    });
    console.log(`\nImages per listing: ${listings.data.map((l) => ((l.relationships?.images?.data as unknown[]) ?? []).length).join(" ")}`);
    console.log("\nNext: fill USER_TYPE_MAP / SERVICE_MAP at the top of this script, then run --dry-run.");
    return;
  }

  // ---------- Plan ----------
  const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
  const report = { usersNew: 0, usersExisting: 0, usersSkipped: [] as string[], listingsNew: 0, listingsExisting: 0, listingsSkipped: [] as string[], photos: 0 };

  const { data: existingProfiles } = await db.from("profiles").select("id, sharetribe_user_id").not("sharetribe_user_id", "is", null);
  const userIdBySt = new Map((existingProfiles ?? []).map((p) => [p.sharetribe_user_id as string, p.id as string]));
  const { data: existingListings } = await db.from("listings").select("sharetribe_listing_id").not("sharetribe_listing_id", "is", null);
  const doneListings = new Set((existingListings ?? []).map((l) => l.sharetribe_listing_id as string));

  // Existing Fluffcy logins by email (someone may have signed up on the new site already).
  const authByEmail = new Map<string, string>();
  for (let page = 1; page <= 50; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) if (u.email) authByEmail.set(u.email.toLowerCase(), u.id);
    if (!data || data.users.length < 1000) break;
  }

  const roleOf = new Map<string, "owner" | "carer" | "vet">();
  for (const u of users.data) {
    const stId = u.id.uuid;
    const a = u.attributes;
    const profile = (a.profile ?? {}) as Json;
    const type = firstKey(profile.publicData as Json, USER_TYPE_KEYS);
    const role = (type && USER_TYPE_MAP[type]) || "owner";
    roleOf.set(stId, role);
    if (a.banned || a.deleted || !a.email) {
      report.usersSkipped.push(`${stId.slice(0, 8)} (${a.deleted ? "deleted" : a.banned ? "banned" : "no email"})`);
      continue;
    }
    if (userIdBySt.has(stId)) {
      report.usersExisting++;
      continue;
    }
    const email = String(a.email).toLowerCase();
    const existing = authByEmail.get(email);
    if (mode === "dry-run") {
      if (existing) report.usersExisting++;
      else report.usersNew++;
      continue;
    }
    let id = existing;
    if (!id) {
      const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || (profile.displayName as string) || "Fluffcy user";
      const phone = ((profile.protectedData as Json)?.phoneNumber as string) ?? "";
      const { data, error } = await db.auth.admin.createUser({
        email,
        password: randomBytes(24).toString("base64url"),
        email_confirm: Boolean(a.emailVerified),
        user_metadata: { full_name: clip(name, 100), phone: clip(phone, 30), role, imported_from: "sharetribe" },
      });
      if (error || !data.user) {
        report.usersSkipped.push(`${stId.slice(0, 8)} (${error?.message ?? "create failed"})`);
        continue;
      }
      id = data.user.id;
      report.usersNew++;
    } else {
      report.usersExisting++;
    }
    // Keep the original join date; only tag (and back-date) profiles this import created.
    const tag: Json = { sharetribe_user_id: stId };
    if (!existing && a.createdAt instanceof Date) tag.created_at = a.createdAt.toISOString();
    const { error } = await db.from("profiles").update(tag).eq("id", id);
    if (error) console.warn(`  could not tag profile ${id}: ${error.message}`);
    userIdBySt.set(stId, id);
  }

  for (const l of listings.data) {
    const stId = l.id.uuid;
    const a = l.attributes;
    const authorSt = (l.relationships?.author?.data as { id: { uuid: string } } | undefined)?.id.uuid;
    if (a.deleted || a.state === "draft") {
      report.listingsSkipped.push(`${stId.slice(0, 8)} (${a.deleted ? "deleted" : "draft"})`);
      continue;
    }
    if (doneListings.has(stId)) {
      report.listingsExisting++;
      continue;
    }
    const pd = (a.publicData ?? {}) as Json;
    const svcKey = firstKey(pd, SERVICE_KEYS);
    const role = authorSt ? roleOf.get(authorSt) : undefined;
    let service = svcKey ? SERVICE_MAP[svcKey] : undefined;
    if (service === "pet_sitting" && ["sitter_home", "pet_hotel"].includes(String(pd.accommodation_type))) service = "boarding";
    if (!service && role === "vet") service = "vet_services";
    if (!service) {
      report.listingsSkipped.push(`${stId.slice(0, 8)} (unmapped service "${svcKey ?? "none"}")`);
      continue;
    }
    if ((role === "vet") !== (service === "vet_services")) {
      report.listingsSkipped.push(`${stId.slice(0, 8)} (service ${service} doesn't fit account type ${role ?? "?"})`);
      continue;
    }
    if (!authorSt || (mode === "apply" && !userIdBySt.has(authorSt))) {
      report.listingsSkipped.push(`${stId.slice(0, 8)} (author not imported)`);
      continue;
    }
    const imageRefs = ((l.relationships?.images?.data as { id: { uuid: string } }[]) ?? []).slice(0, 10);
    if (mode === "dry-run") {
      report.listingsNew++;
      report.photos += imageRefs.length;
      continue;
    }

    const providerId = userIdBySt.get(authorSt)!;
    const geo = a.geolocation as { lat: number; lng: number } | null;
    const okGeo = geo && inCyprus(geo.lat, geo.lng);
    const price = a.price as { amount: number; currency: string } | null;
    const loc = (pd.location ?? {}) as Json;
    const { data: row, error } = await db
      .from("listings")
      .insert({
        provider_id: providerId,
        service_type: service,
        title: clip(a.title, 80),
        description: clip(a.description, 5000),
        price_cents: price?.currency === "EUR" && price.amount >= 100 ? Math.min(price.amount, 1000000) : null,
        booking_mode: "request_and_pay",
        area: okGeo ? await areaFor(geo.lat, geo.lng) : null,
        lat_public: okGeo ? roundForPublic(geo.lat) : null,
        lng_public: okGeo ? roundForPublic(geo.lng) : null,
        // Published on Sharetribe = already approved there; awaiting approval → our admin queue; closed → draft.
        status: a.state === "published" ? "published" : a.state === "pendingApproval" ? "pending_review" : "draft",
        submitted_at: a.state === "pendingApproval" ? new Date().toISOString() : null,
        reviewed_at: a.state === "published" ? new Date().toISOString() : null,
        sharetribe_listing_id: stId,
        created_at: a.createdAt instanceof Date ? a.createdAt.toISOString() : undefined,
      })
      .select("id")
      .single();
    if (error || !row) {
      report.listingsSkipped.push(`${stId.slice(0, 8)} (${error?.message ?? "insert failed"})`);
      continue;
    }
    report.listingsNew++;
    if (okGeo) await db.from("listing_private").upsert({ listing_id: row.id, address: clip(loc.address, 300) || null, lat: geo.lat, lng: geo.lng });

    // Photos: download from Sharetribe's CDN, upload to our public bucket.
    let pos = 0;
    for (const ref of imageRefs) {
      const img = listings.included.get(`image/${ref.id.uuid}`);
      const variants = (img?.attributes.variants ?? {}) as Record<string, { url: string } | null>;
      const url = variants["scaled-xlarge"]?.url ?? variants.default?.url;
      if (!url) continue;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const type = res.headers.get("content-type") ?? "image/jpeg";
        const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
        const path = `${providerId}/${row.id}/st-${ref.id.uuid}.${ext}`;
        const up = await db.storage.from("listing-photos").upload(path, Buffer.from(await res.arrayBuffer()), { contentType: type, upsert: true });
        if (up.error) throw up.error;
        await db.from("listing_photos").insert({ listing_id: row.id, storage_path: path, position: pos++ });
        report.photos++;
      } catch (e) {
        console.warn(`  photo ${ref.id.uuid.slice(0, 8)} for listing ${stId.slice(0, 8)} failed: ${(e as Error).message}`);
      }
    }
  }

  // Backfill area names on earlier imports that have none (or only a house number).
  if (mode === "apply") {
    const { data: noArea } = await db.from("listings").select("id, area, listing_private(lat, lng)").not("sharetribe_listing_id", "is", null);
    for (const r of noArea ?? []) {
      const priv = (Array.isArray(r.listing_private) ? r.listing_private[0] : r.listing_private) as { lat: number; lng: number } | null;
      if (!priv?.lat || (r.area && /[a-z]/i.test(r.area))) continue;
      const area = await areaFor(priv.lat, priv.lng);
      if (area) await db.from("listings").update({ area }).eq("id", r.id);
    }
  }

  console.log(`\n${mode === "dry-run" ? "DRY RUN — nothing written" : "IMPORT DONE"}`);
  console.log(`Users:    ${report.usersNew} new, ${report.usersExisting} already there, ${report.usersSkipped.length} skipped`);
  console.log(`Listings: ${report.listingsNew} new, ${report.listingsExisting} already there, ${report.listingsSkipped.length} skipped`);
  console.log(`Photos:   ${report.photos}`);
  if (report.usersSkipped.length) console.log(`\nSkipped users:\n  ${report.usersSkipped.join("\n  ")}`);
  if (report.listingsSkipped.length) console.log(`\nSkipped listings:\n  ${report.listingsSkipped.join("\n  ")}`);
}

main().catch((e) => {
  const err = e?.data?.errors?.[0];
  console.error("Failed:", err ? `${e.status} ${err.title}` : e?.message ?? e);
  process.exit(1);
});
