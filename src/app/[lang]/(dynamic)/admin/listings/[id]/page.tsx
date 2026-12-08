import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { LISTING_COLUMNS, type Listing } from "@/lib/listings";
import { approveListing, rejectListing, setIdDocumentStatus } from "@/app/actions/admin";
import { ListingView } from "@/components/listings/ListingView";
import { StatusBadge } from "@/components/listings/StatusBadge";
import { Card, inputClass } from "@/components/ui";
import type { QuestionnaireAnswers } from "@/lib/questionnaire";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.listings, robots: { index: false } };
}

export default async function AdminReviewListingPage({ params }: PageProps<"/[lang]/admin/listings/[id]">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  await requireAdmin(locale, `/admin/listings/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: listing } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle<Listing>();
  if (!listing) notFound();

  const [{ data: photos }, { data: priv }, { data: exceptions }, { data: provider }, { data: idDoc }, authUser] = await Promise.all([
    supabase.from("listing_photos").select("id, storage_path").eq("listing_id", id).order("position"),
    supabase.from("listing_private").select("address").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_availability").select("date, status").eq("listing_id", id),
    supabase.from("profiles").select("full_name, phone, role, created_at, sharetribe_user_id").eq("id", listing.provider_id).single(),
    supabase.from("id_documents").select("id, storage_path, status, created_at").eq("user_id", listing.provider_id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    createAdminClient().auth.admin.getUserById(listing.provider_id),
  ]);
  const { data: quiz } = await supabase.from("carer_questionnaires").select("answers, submitted_at").eq("user_id", listing.provider_id).maybeSingle();
  const qa = quiz?.answers as QuestionnaireAnswers | undefined;
  const qt = t.listingForm.quiz;

  // Private ID document: short-lived link, only works for admins (storage policy).
  const idUrl = idDoc
    ? (await supabase.storage.from("id-documents").createSignedUrl(idDoc.storage_path, 300)).data?.signedUrl
    : null;
  const a = t.admin;

  const adminPanel = (
    <div className="space-y-5 text-sm">
      <StatusBadge status={listing.status} label={t.status[listing.status]} />
      <div>
        <p className="font-bold text-navy">{a.contact}</p>
        <p>{provider?.full_name}</p>
        <p>{provider?.phone}</p>
        <p className="break-all">{authUser.data.user?.email}</p>
      </div>
      <div>
        <p className="font-bold text-navy">{a.exactAddress}</p>
        <p className="text-muted">{priv?.address || "—"}</p>
      </div>
      <div>
        <p className="font-bold text-navy">{a.idDoc}</p>
        {idDoc ? (
          <>
            <p className="text-muted">{t.listingForm.idStatus[idDoc.status as "submitted" | "verified" | "rejected"]}</p>
            {idUrl && <a href={idUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-navy underline">{a.viewId}</a>}
            {idDoc.status === "submitted" && (
              <div className="mt-2 flex gap-3">
                {(["verified", "rejected"] as const).map((s) => (
                  <form key={s} action={setIdDocumentStatus}>
                    <input type="hidden" name="doc_id" value={idDoc.id} />
                    <input type="hidden" name="status" value={s} />
                    <input type="hidden" name="back" value={`/admin/listings/${id}`} />
                    <button className={`font-semibold underline ${s === "rejected" ? "text-red-700" : "text-navy"}`}>
                      {s === "verified" ? a.markVerified : a.markRejected}
                    </button>
                  </form>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="text-muted">{a.noIdDoc}</p>
        )}
      </div>

      {provider?.role === "carer" && (
        <div>
          <p className="font-bold text-navy">{a.questionnaire.title}</p>
          {qa ? (
            <dl className="mt-1 space-y-2">
              <div><dt className="text-xs text-muted">{qt.experience}</dt><dd>{qt.experienceOptions[qa.experience]}</dd></div>
              <div><dt className="text-xs text-muted">{qt.animals}</dt><dd>{qa.animals.map((x) => qt.animalOptions[x]).join(", ")}</dd></div>
              {([["ownPets", qt.ownPets], ["emergency", qt.emergency], ["difficult", qt.difficult], ["firstAid", qt.firstAid]] as const).map(([k, label]) => (
                <div key={k}><dt className="text-xs text-muted">{label}</dt><dd className="whitespace-pre-line">{qa[k] || "—"}</dd></div>
              ))}
            </dl>
          ) : (
            <p className="text-muted">{provider.sharetribe_user_id ? a.questionnaire.imported : a.questionnaire.none}</p>
          )}
        </div>
      )}

      {listing.status === "pending_review" && (
        <div className="space-y-4 border-t border-cream-200 pt-4">
          <form action={approveListing}>
            <input type="hidden" name="listing_id" value={id} />
            <button className="w-full rounded-full bg-mint px-5 py-3 font-bold text-navy hover:bg-mint-600">{a.approve}</button>
          </form>
          <form action={rejectListing} className="space-y-2">
            <input type="hidden" name="listing_id" value={id} />
            <label className="block text-xs font-semibold text-navy">
              {a.rejectReason}
              <textarea name="reason" required minLength={3} maxLength={1000} rows={3} className={`${inputClass} mt-1 text-sm`} />
            </label>
            <button className="w-full rounded-full border-2 border-red-700 px-5 py-2.5 font-bold text-red-700 hover:bg-red-50">{a.reject}</button>
          </form>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/admin/listings" className="text-sm font-semibold text-navy underline">← {a.nav.listings}</Link>
      <div className="mt-4">
        <ListingView
          t={t}
          locale={locale}
          listing={listing}
          photos={photos ?? []}
          provider={provider ? { first_name: provider.full_name.split(" ")[0], member_since: provider.created_at } : null}
          exceptions={(exceptions ?? []) as { date: string; status: "open" | "blocked" }[]}
          sidebar={adminPanel}
        />
      </div>
      {!photos?.length && <Card className="mt-4 text-sm text-muted">No photos.</Card>}
    </div>
  );
}
