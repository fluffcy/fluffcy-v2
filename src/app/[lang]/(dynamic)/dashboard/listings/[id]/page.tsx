import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LISTING_COLUMNS, listingChecklist, unitFor, type Listing } from "@/lib/listings";
import { questionnaireDone } from "@/lib/questionnaire.server";
import type { QuestionnaireAnswers } from "@/lib/questionnaire";
import { Alert, Card, ConfirmButton } from "@/components/ui";
import { StatusBadge } from "@/components/listings/StatusBadge";
import {
  AvailabilityEditor,
  DetailsForm,
  IdDocumentUpload,
  LocationPicker,
  PhotoManager,
  SubmitForm,
  QuestionnaireForm,
} from "@/components/listings/EditorForms";
import { deleteListing, pauseListing, resumeListing, withdrawListing } from "@/app/actions/listings";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.createListingTitle };
}

const STEPS = ["details", "photos", "location", "availability", "verify"] as const;
type Step = (typeof STEPS)[number];

export default async function EditListingPage({ params, searchParams }: PageProps<"/[lang]/dashboard/listings/[id]">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href(`/dashboard/listings/${id}`));
  if (profile.role === "owner") redirect(href("/pets"));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const sp = await searchParams;
  const step: Step = STEPS.includes(sp.step as Step) ? (sp.step as Step) : "details";

  const supabase = await createClient();
  const [{ data: listing }, { data: photos }, { data: priv }, { data: exceptions }, { data: idDoc }] = await Promise.all([
    supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).eq("provider_id", profile.id).maybeSingle<Listing>(),
    supabase.from("listing_photos").select("id, storage_path").eq("listing_id", id).order("position"),
    supabase.from("listing_private").select("address, lat, lng").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_availability").select("date, status").eq("listing_id", id).gte("date", new Date().toISOString().slice(0, 10)),
    supabase.from("id_documents").select("status").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const [quizDone, { data: quiz }] = await Promise.all([
    questionnaireDone(supabase, profile.id),
    supabase.from("carer_questionnaires").select("answers").eq("user_id", profile.id).maybeSingle(),
  ]);
  if (!listing) notFound();

  const f = t.listingForm;
  const locked = listing.status === "pending_review";
  const idStatus = (idDoc?.status ?? "none") as keyof typeof f.idStatus;
  const checklist = listingChecklist(listing, photos?.length ?? 0, idStatus === "submitted" || idStatus === "verified", quizDone);
  const complete = Object.values(checklist).every(Boolean);
  const stepHref = (s: Step) => `${href(`/dashboard/listings/${id}`)}?step=${s}`;
  const nextStep = STEPS[STEPS.indexOf(step) + 1];
  const hidden = (
    <>
      <input type="hidden" name="listing_id" value={id} />
      <input type="hidden" name="locale" value={locale} />
    </>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link href={href("/dashboard")} className="text-sm font-semibold text-navy underline">← {f.back}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold text-navy sm:text-3xl">{listing.title || t.dashboard.createListingTitle}</h1>
        <StatusBadge status={listing.status} label={t.status[listing.status]} />
      </div>
      {listing.status === "rejected" && listing.rejection_reason && (
        <Alert kind="error">{t.dashboard.rejectedNote} {listing.rejection_reason}</Alert>
      )}
      {locked && <Alert kind="info">{f.lockedPending}</Alert>}

      {/* Steps */}
      <nav className="-mx-4 overflow-x-auto px-4">
        <ol className="flex min-w-max gap-2">
          {STEPS.map((s, i) => (
            <li key={s}>
              <Link
                href={stepHref(s)}
                aria-current={s === step ? "step" : undefined}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
                  s === step ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200 hover:bg-cream"
                }`}
              >
                <span className="text-xs opacity-70">{i + 1}</span>
                {f.steps[s]}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <Card>
        {step === "details" && (
          <DetailsForm
            t={f}
            listing={listing}
            unitLabel={t.units[unitFor(listing.service_type)]}
            isVet={profile.role === "vet"}
            locked={locked}
            nextHref={locked ? undefined : stepHref("photos")}
          />
        )}
        {step === "photos" && (
          <PhotoManager t={f} listingId={id} userId={profile.id} photos={photos ?? []} locked={locked} />
        )}
        {step === "location" && (
          <LocationPicker
            t={f}
            listingId={id}
            locked={locked}
            nextHref={locked ? undefined : stepHref("availability")}
            initial={{ address: priv?.address ?? "", area: listing.area ?? "", lat: priv?.lat ?? null, lng: priv?.lng ?? null }}
          />
        )}
        {step === "availability" && (
          <AvailabilityEditor
            t={f}
            listingId={id}
            locale={locale}
            locked={locked}
            nextHref={locked ? undefined : stepHref("verify")}
            weekdaysLong={t.weekdays.long}
            calendarLabels={{
              weekdaysShort: t.weekdays.short,
              prevMonth: f.prevMonth,
              nextMonth: f.nextMonth,
              legendOpen: f.legendOpen,
              legendBlocked: f.legendBlocked,
            }}
            initial={{
              weekdays: listing.default_weekdays,
              capacity: listing.daily_capacity,
              exceptions: (exceptions ?? []) as { date: string; status: "open" | "blocked" }[],
            }}
          />
        )}
        {step === "verify" && (
          <div className="space-y-8">
            {quizDone !== null && (quiz || !quizDone) && (
              <section>
                <h2 className="text-xl font-bold text-navy">{f.quiz.title}</h2>
                <p className="mb-4 mt-1 text-muted">{f.quiz.text}</p>
                <QuestionnaireForm t={f} answers={(quiz?.answers as Partial<QuestionnaireAnswers>) ?? null} />
              </section>
            )}
            <section>
              <h2 className="text-xl font-bold text-navy">{f.idTitle}</h2>
              <p className="mt-1 text-muted">{f.idText}</p>
              <p className="mt-3 text-sm font-semibold text-navy">{f.idStatus[idStatus]}</p>
              {idStatus !== "verified" && idStatus !== "submitted" && (
                <div className="mt-3"><IdDocumentUpload t={f} userId={profile.id} /></div>
              )}
            </section>

            <section>
              <h2 className="text-xl font-bold text-navy">{f.submitTitle}</h2>
              <p className="mt-1 text-muted">{f.submitText}</p>
              <ul className="mt-4 space-y-2">
                {(Object.keys(checklist) as (keyof typeof f.checklist)[]).map((k) => (
                  <li key={k} className="flex items-center gap-2 text-sm">
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${checklist[k] ? "bg-mint text-navy" : "bg-cream-200 text-muted"}`}>
                      {checklist[k] ? "✓" : ""}
                    </span>
                    {f.checklist[k]}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                {(listing.status === "draft" || listing.status === "rejected") && (
                  <SubmitForm t={f} listingId={id} canSubmit={complete} />
                )}
                {listing.status === "pending_review" && (
                  <form action={withdrawListing}>{hidden}<button className="font-semibold text-navy underline">{f.withdraw}</button></form>
                )}
                {listing.status === "published" && (
                  <form action={pauseListing}>{hidden}<button className="font-semibold text-navy underline">{f.pause}</button></form>
                )}
                {listing.status === "closed" && (
                  <form action={resumeListing}>{hidden}<button className="rounded-full bg-mint px-6 py-3 font-bold text-navy">{f.resume}</button></form>
                )}
                {(listing.status === "draft" || listing.status === "rejected") && (
                  <form action={deleteListing}>{hidden}<ConfirmButton message={f.deleteConfirm} className="text-sm font-semibold text-red-700 underline">{f.delete}</ConfirmButton></form>
                )}
              </div>
            </section>
          </div>
        )}
      </Card>

      {/* Steps with a form move on through their own "Save and continue" button, so nothing typed is lost. */}
      {nextStep && (locked || step === "photos") && (
        <div className="text-right">
          <Link href={stepHref(nextStep)} className="font-semibold text-navy underline">{f.next}: {f.steps[nextStep]} →</Link>
        </div>
      )}
    </div>
  );
}
