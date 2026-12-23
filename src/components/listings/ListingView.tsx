import Image from "next/image";
import Link from "next/link";
import { Stars } from "@/components/reviews/Stars";
import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { localePath, type Locale } from "@/i18n/config";
import { SERVICE_TYPES } from "@/lib/services";
import { formatEuro, photoUrl, unitFor, type Listing } from "@/lib/listings";
import { Card } from "@/components/ui";
import { MapView } from "@/components/map/MapView";
import { ReadOnlyCalendar } from "./ReadOnlyCalendar";

/** The listing as owners see it. Used by the public page and the admin review page. */
export function ListingView({
  t,
  locale,
  listing,
  photos,
  provider,
  exceptions,
  sidebar,
  rating,
  reviews,
  providerHref,
}: {
  t: Dictionary;
  locale: string;
  listing: Listing;
  photos: { id: string; storage_path: string }[];
  provider: { first_name: string; member_since: string } | null;
  exceptions: { date: string; status: "open" | "blocked" }[];
  /** Booking box (public) or admin actions */
  sidebar?: ReactNode;
  rating?: { avg: number; count: number } | null;
  reviews?: { id: string; rating: number; body: string; created_at: string; author_first_name: string }[];
  providerHref?: string;
}) {
  const service = SERVICE_TYPES.find((s) => s.code === listing.service_type)!;
  const [cover, ...rest] = photos;
  const lp = t.listingPage;

  return (
    <div className="space-y-6">
      {/* Photos */}
      {cover ? (
        rest.length < 2 ? (
          // 1–2 photos: simple side-by-side
          <div className={`grid gap-2 overflow-hidden rounded-3xl ${rest.length ? "sm:grid-cols-2" : ""}`}>
            {[cover, ...rest].map((p, i) => (
              <div key={p.id} className={`relative aspect-[4/3] ${i > 0 ? "hidden sm:block" : ""} ${rest.length ? "" : "sm:aspect-[21/9]"}`}>
                <Image src={photoUrl(p.storage_path)} alt={i === 0 ? listing.title : ""} fill priority={i === 0} sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
              </div>
            ))}
          </div>
        ) : (
          // 3+ photos: big cover + up to 4 small
          <div className="grid gap-2 overflow-hidden rounded-3xl sm:grid-cols-4 sm:grid-rows-2">
            <div className="relative aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto sm:min-h-80">
              <Image src={photoUrl(cover.storage_path)} alt={listing.title} fill priority sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
            </div>
            {rest.slice(0, 4).map((p) => (
              <div key={p.id} className={`relative hidden aspect-[4/3] sm:block ${rest.length === 2 ? "sm:col-span-2" : ""}`}>
                <Image src={photoUrl(p.storage_path)} alt="" fill sizes="25vw" className="object-cover" />
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="flex aspect-[3/1] items-center justify-center rounded-3xl bg-cream-200 text-6xl" aria-hidden="true">{service.icon}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <div>
            <p className="text-sm font-semibold text-mint-600">{service.icon} {t.services[listing.service_type].name}</p>
            <h1 className="mt-1 text-3xl font-extrabold text-navy">{listing.title}</h1>
            {rating && rating.count > 0 && (
              <a href="#reviews" className="mt-2 inline-block"><Stars rating={rating.avg} count={rating.count} /></a>
            )}
            <p className="mt-2 text-muted">
              {listing.area && <>📍 {listing.area} · </>}
              {provider && (providerHref ? (
                <Link href={providerHref} className="underline decoration-cream-200 underline-offset-2 hover:text-navy">{lp.by.replace("{name}", provider.first_name)}</Link>
              ) : lp.by.replace("{name}", provider.first_name))}
              {provider && <> · {lp.memberSince.replace("{year}", String(new Date(provider.member_since).getFullYear()))}</>}
            </p>
            {listing.has_own_pets !== null && (
              <p className="mt-3 inline-block rounded-full bg-mint-100 px-3 py-1 text-sm font-semibold text-navy">
                {listing.has_own_pets ? `🐾 ${lp.hasPets}` : `🏡 ${lp.noPets}`}
              </p>
            )}
          </div>

          <Card>
            <h2 className="text-lg font-bold text-navy">{lp.about}</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed">{listing.description}</p>
            {listing.qualifications && (
              <>
                <h3 className="mt-6 font-bold text-navy">{lp.qualifications}</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{listing.qualifications}</p>
              </>
            )}
          </Card>

          {listing.lat_public != null && (
            <Card>
              <h2 className="mb-3 text-lg font-bold text-navy">{lp.location}</h2>
              <MapView lat={listing.lat_public} lng={listing.lng_public} approximate height={260} />
              <p className="mt-2 text-xs text-muted">{lp.locationNote}</p>
            </Card>
          )}

          {reviews && (
            <Card>
              <h2 id="reviews" className="scroll-mt-24 text-lg font-bold text-navy">
                {t.reviews.title}
                {rating && rating.count > 0 && <span className="ml-2 align-middle"><Stars rating={rating.avg} count={rating.count} /></span>}
              </h2>
              {reviews.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{t.reviews.none}</p>
              ) : (
                <ul className="mt-4 divide-y divide-cream-200">
                  {reviews.map((r) => (
                    <li key={r.id} className="py-4 first:pt-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <strong className="text-navy">{r.author_first_name}</strong>
                        <Stars rating={r.rating} />
                        <span className="text-muted">· {new Date(r.created_at).toLocaleDateString(locale === "en" ? "en-GB" : locale, { month: "long", year: "numeric" })}</span>
                      </div>
                      {r.body && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{r.body}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card>
            <h2 className="mb-3 text-lg font-bold text-navy">{lp.availability}</h2>
            <div className="max-w-sm">
              <ReadOnlyCalendar
                weekdays={listing.default_weekdays}
                exceptions={exceptions}
                locale={locale}
                labels={{
                  weekdaysShort: t.weekdays.short,
                  prevMonth: t.listingForm.prevMonth,
                  nextMonth: t.listingForm.nextMonth,
                  legendOpen: t.listingForm.legendOpen,
                  legendBlocked: t.listingForm.legendBlocked,
                }}
              />
            </div>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <p className="text-3xl font-extrabold text-navy">
              {formatEuro(listing.price_cents, locale)}
              <span className="ml-1 text-base font-semibold text-muted">{t.units[unitFor(listing.service_type)]}</span>
            </p>
            {listing.booking_mode === "request_and_pay" && <p className="mt-1 text-xs text-muted">{lp.feeNote}</p>}
            {sidebar && <div className="mt-5">{sidebar}</div>}
          </Card>
          <p className="flex gap-2 rounded-2xl bg-mint/20 p-4 text-xs text-navy/80">
            <span aria-hidden="true">🛡️</span>
            <span>
              {lp.safetyNote}{" "}
              <Link href={localePath(locale as Locale, "/safety")} className="font-bold text-navy underline hover:text-mint-600">{lp.safetyLink}</Link>
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
}
