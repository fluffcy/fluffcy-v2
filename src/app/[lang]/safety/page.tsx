import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { Paw } from "@/components/Paw";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.safety.title, description: t.safety.description };
}

/** Linkifies the support address inside a translated sentence. */
function withEmail(text: string) {
  const email = "support@fluffcy.com";
  const i = text.indexOf(email);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <a href={`mailto:${email}`} className="font-semibold text-navy underline hover:text-mint-600">{email}</a>
      {text.slice(i + email.length)}
    </>
  );
}

export default async function SafetyPage() {
  const { t, href } = await getI18n();
  const s = t.safety;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="flex items-center gap-3 text-3xl font-extrabold text-navy sm:text-4xl">
        {s.title} <Paw className="h-8 w-8 text-mint" rotate={-12} />
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{s.intro}</p>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {s.sections.map((sec) => (
          <section key={sec.title} className="rounded-3xl bg-white p-6 ring-1 ring-cream-200">
            <span className="text-3xl" aria-hidden="true">{sec.icon}</span>
            <h2 className="mt-3 text-xl font-bold text-navy">{sec.title}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {sec.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-0.5 text-mint-600" aria-hidden="true">✓</span>
                  <span>{withEmail(item)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="rounded-3xl bg-mint/30 p-6 ring-1 ring-mint">
          <span className="text-3xl" aria-hidden="true">🐾</span>
          <h2 className="mt-3 text-xl font-bold text-navy">{s.carersTitle}</h2>
          <ul className="mt-3 space-y-2 text-sm text-navy/80">
            {s.carers.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-0.5" aria-hidden="true">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-10 flex flex-col items-start gap-4 rounded-3xl bg-navy p-8 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">{s.contactTitle}</h2>
          <p className="mt-1 text-white/80">
            {s.contactText.split("support@fluffcy.com").flatMap((part, i) =>
              i === 0 ? [part] : [<a key={i} href="mailto:support@fluffcy.com" className="font-semibold text-mint underline">support@fluffcy.com</a>, part],
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={href("/search")} className="rounded-full bg-mint px-6 py-3 font-bold text-navy hover:bg-mint-600">{s.cta}</Link>
          <Link href={href("/signup")} className="rounded-full bg-white/10 px-6 py-3 font-bold text-white ring-1 ring-white/30 hover:bg-white/20">{s.ctaCarer}</Link>
        </div>
      </div>
    </div>
  );
}
