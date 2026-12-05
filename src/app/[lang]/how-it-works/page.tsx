import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.howItWorks.title };
}

export default async function HowItWorksPage() {
  const { t, href } = await getI18n();
  const groups = [
    { title: t.howItWorks.ownersTitle, steps: t.howItWorks.owners },
    { title: t.howItWorks.carersTitle, steps: t.howItWorks.carers },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-extrabold text-navy sm:text-4xl">{t.howItWorks.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{t.howItWorks.intro}</p>

      {groups.map((g) => (
        <section key={g.title} className="mt-12">
          <h2 className="text-2xl font-bold text-navy">{g.title}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {g.steps.map((s, i) => (
              <li key={s.title} className="rounded-3xl bg-white p-6 ring-1 ring-cream-200">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mint font-extrabold text-navy">{i + 1}</span>
                <h3 className="mt-4 font-bold text-navy">{s.title}</h3>
                <p className="mt-1 text-sm text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <Link href={href("/search")} className="mt-12 inline-block rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">
        {t.howItWorks.cta}
      </Link>
    </div>
  );
}
