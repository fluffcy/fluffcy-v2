import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/stripe";

// Old Sharetribe listing/profile links: find the imported record by its Sharetribe id.
// Reached through a rewrite in src/proxy.ts, so the values come from the path, not the query string.
export async function GET(_request: Request, { params }: RouteContext<"/api/legacy/[kind]/[id]">) {
  const { kind, id } = await params;
  const go = (path: string) => NextResponse.redirect(new URL(path, siteUrl()), 308);
  if (!/^[0-9a-f-]{36}$/.test(id)) return go("/search");
  const db = createAdminClient();

  if (kind === "listing") {
    const { data } = await db.from("listings").select("id, status").eq("sharetribe_listing_id", id).maybeSingle();
    return go(data && data.status === "published" ? `/listings/${data.id}` : "/search");
  }
  if (kind === "user") {
    const { data } = await db.from("profiles").select("id, role, suspended_at").eq("sharetribe_user_id", id).maybeSingle();
    return go(data && data.role !== "owner" && !data.suspended_at ? `/providers/${data.id}` : "/search");
  }
  return go("/search");
}
