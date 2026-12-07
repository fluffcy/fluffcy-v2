import Image from "next/image";
import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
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
}: {
  t: Dictionary;
  locale: string;
  listing: Listing;
  photos: { id: string; storage_path: string }[];
  provider: { first_name: string; member_since: string } | null;
  exceptions: { date: string; status: "open" | "blocked" }[];
  /** Booking box (public) or admin actions */
  sidebar?: ReactNode;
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
            <p className="mt-2 text-muted">
              {listing.area && <>📍 {listing.area} · </>}
              {provider && lp.by.replace("{name}", provider.first_name)}
              {provider && <> · {lp.memberSince.replace("{year}", String(new Date(provider.member_since).getFullYear()))}</>}
            </p>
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
        </aside>
      </div>
    </div>
  );
}
