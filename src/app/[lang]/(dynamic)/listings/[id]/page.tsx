import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { io } from "next/cache";
import { getI18n } from "@/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { LISTING_COLUMNS, type Listing } from "@/lib/listings";
import { ListingView } from "@/components/listings/ListingView";
import { getCurrentProfile } from "@/lib/auth";
import { startConversation } from "@/app/actions/messages";
import { Alert } from "@/components/ui";

// Public listings are visible to everyone; owners and admins can also preview unpublished ones.
export const instant = false;

const loadListing = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  await io(); // per-request (visibility depends on who is logged in)
  const supabase = await createClient();
  // Row-Level Security decides visibility: published for everyone, otherwise only the provider/admins.
  const { data } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle<Listing>();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/[lang]/listings/[id]">): Promise<Metadata> {
  const listing = await loadListing((await params).id);
  if (!listing) return {};
  return {
    title: listing.title,
    description: listing.description.slice(0, 160),
    robots: listing.status === "published" ? undefined : { index: false },
  };
}

export default async function ListingPage({ params, searchParams }: PageProps<"/[lang]/listings/[id]">) {
  const { id } = await params;
  const { t, locale, href } = await getI18n();
  const listing = await loadListing(id);
  if (!listing) notFound();

  const supabase = await createClient();
  const [{ data: photos }, { data: exceptions }, { data: providerRows }] = await Promise.all([
    supabase.from("listing_photos").select("id, storage_path").eq("listing_id", id).order("position"),
    supabase.from("listing_availability").select("date, status").eq("listing_id", id).gte("date", new Date().toISOString().slice(0, 10)),
    supabase.rpc("public_profile", { pid: listing.provider_id }),
  ]);
  const provider = providerRows?.[0] ?? null;
  const lp = t.listingPage;
  const name = provider?.first_name ?? "";

  const viewer = await getCurrentProfile();
  const isOwnListing = viewer?.id === listing.provider_id;
  const msgError = (await searchParams).msg;

  // "Message" opens (or starts) a conversation. Booking requests arrive in M6.
  const messageButton = (primary: boolean, label: string) => (
    <form action={startConversation}>
      <input type="hidden" name="listing_id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      <button
        className={
          primary
            ? "block w-full rounded-full bg-navy px-5 py-3 text-center font-bold text-white hover:bg-navy-700"
            : "block w-full rounded-full border-2 border-navy px-5 py-2.5 text-center font-bold text-navy hover:bg-cream"
        }
      >
        {label}
      </button>
    </form>
  );
  const sidebar = isOwnListing ? null : listing.status !== "published" ? null : (
    <div className="space-y-3">
      {msgError === "unavailable" && <Alert kind="error">{t.inbox.errors.unavailable}</Alert>}
      {listing.booking_mode === "request_and_pay" ? (
        <>
          <span aria-disabled className="block w-full cursor-not-allowed rounded-full bg-navy/50 px-5 py-3 text-center font-bold text-white">{lp.request}</span>
          {messageButton(false, lp.message.replace("{name}", name))}
          <p className="text-center text-xs text-muted">{lp.comingSoon}</p>
        </>
      ) : (
        messageButton(true, lp.enquire)
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8">
      {listing.status !== "published" && (
        <Alert kind="info">
          {lp.preview}{" "}
          <Link href={href(`/dashboard/listings/${id}`)} className="font-semibold underline">{t.dashboard.edit}</Link>
        </Alert>
      )}
      <ListingView
        t={t}
        locale={locale}
        listing={listing}
        photos={photos ?? []}
        provider={provider}
        exceptions={(exceptions ?? []) as { date: string; status: "open" | "blocked" }[]}
        sidebar={sidebar}
      />
    </div>
  );
}
