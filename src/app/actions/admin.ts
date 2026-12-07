"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { emailListingReviewed } from "@/lib/email";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Every admin action re-checks that the caller is an admin (RLS checks again in the database). */
async function requireAdmin() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) redirect("/login");
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", uid).single();
  if (!data?.is_admin) redirect("/");
  return supabase;
}

const id = z.string().uuid();

export async function approveListing(form: FormData) {
  const supabase = await requireAdmin();
  const listingId = id.parse(form.get("listing_id"));
  await supabase.from("listings").update({ status: "published", rejection_reason: null }).eq("id", listingId).eq("status", "pending_review");
  updateTag("listings"); // show it in search right away
  after(() => emailListingReviewed(listingId, true));
  redirect(`/admin/listings?done=approved`);
}

export async function rejectListing(form: FormData) {
  const supabase = await requireAdmin();
  const listingId = id.parse(form.get("listing_id"));
  const reason = z.string().trim().min(3).max(1000).parse(form.get("reason"));
  await supabase.from("listings").update({ status: "rejected", rejection_reason: reason }).eq("id", listingId);
  updateTag("listings");
  after(() => emailListingReviewed(listingId, false, reason));
  redirect(`/admin/listings?done=rejected`);
}

export async function setIdDocumentStatus(form: FormData) {
  const supabase = await requireAdmin();
  const docId = id.parse(form.get("doc_id"));
  const status = z.enum(["verified", "rejected"]).parse(form.get("status"));
  const { data: claims } = await supabase.auth.getClaims();
  await supabase
    .from("id_documents")
    .update({ status, reviewed_by: claims?.claims?.sub, reviewed_at: new Date().toISOString() })
    .eq("id", docId);
  const back = String(form.get("back") ?? "/admin/id-documents");
  redirect(back.startsWith("/admin") ? back : "/admin/id-documents");
}
