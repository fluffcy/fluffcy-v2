import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { SERVICE_TYPES } from "@/lib/services";

export default async function HomePage() {
  const { t, href } = await getI18n();

  return (
    <>
      {/* Hero + search */}
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <h1 className="max-w-2xl text-4xl font-extrabold leading-tight sm:text-5xl">{t.home.heroTitle}</h1>
          <p className="mt-4 max-w-xl text-lg text-white/80">{t.home.heroSubtitle}</p>

          <form action={href("/search")} method="get" className="mt-8 grid gap-3 rounded-3xl bg-white p-3 text-ink shadow-xl sm:grid-cols-[1fr_1fr_auto]">
            <label className="flex flex-col rounded-2xl px-3 py-2 hover:bg-cream">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">{t.home.searchService}</span>
              <select name="service" defaultValue="" className="bg-transparent py-1 font-semibold text-navy outline-none">
                <option value="">{t.home.searchAnyService}</option>
                {SERVICE_TYPES.map((s) => (
                  <option key={s.code} value={s.code}>{t.services[s.code].name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col rounded-2xl px-3 py-2 hover:bg-cream">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">{t.home.searchArea}</span>
              <input name="area" placeholder={t.home.searchAreaPlaceholder} className="bg-transparent py-1 font-semibold text-navy outline-none placeholder:font-normal placeholder:text-muted" />
            </label>
            <button type="submit" className="rounded-2xl bg-mint px-8 py-3 font-bold text-navy hover:bg-mint-600">
              {t.home.searchButton}
            </button>
          </form>
        </div>
      </section>

      {/* Services */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-extrabold text-navy sm:text-3xl">{t.home.servicesTitle}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_TYPES.map((s) => (
            <Link
              key={s.code}
              href={`${href("/search")}?service=${s.code}`}
              className="group rounded-3xl bg-white p-6 shadow-sm ring-1 ring-cream-200 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-mint-100 text-2xl" aria-hidden="true">{s.icon}</span>
              <h3 className="mt-4 text-lg font-bold text-navy group-hover:text-mint-600">{t.services[s.code].name}</h3>
              <p className="mt-1 text-sm text-muted">{t.services[s.code].short}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-2xl font-extrabold text-navy sm:text-3xl">{t.home.trustTitle}</h2>
          <div className="mt-8 grid gap-8 sm:grid-cols-3">
            {[
              [t.home.trust1Title, t.home.trust1Text, "✅"],
              [t.home.trust2Title, t.home.trust2Text, "🔒"],
              [t.home.trust3Title, t.home.trust3Text, "💬"],
            ].map(([title, text, icon]) => (
              <div key={title}>
                <span className="text-3xl" aria-hidden="true">{icon}</span>
                <h3 className="mt-3 font-bold text-navy">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Carer CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="flex flex-col items-start gap-6 rounded-3xl bg-mint p-8 sm:flex-row sm:items-center sm:justify-between sm:p-12">
          <div className="max-w-xl">
            <h2 className="text-2xl font-extrabold text-navy sm:text-3xl">{t.home.carerTitle}</h2>
            <p className="mt-2 text-navy/80">{t.home.carerText}</p>
          </div>
          <Link href={href("/signup")} className="shrink-0 rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">
            {t.home.carerButton}
          </Link>
        </div>
      </section>
    </>
  );
}
