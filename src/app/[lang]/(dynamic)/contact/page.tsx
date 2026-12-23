import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { ContactForm } from "@/components/forms/ContactForm";
import { getCurrentProfile } from "@/lib/auth";
import { SUPPORT_EMAIL, isContactTopic } from "@/lib/contact";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.contact.title, description: t.contact.intro };
}

export default async function ContactPage({ searchParams }: PageProps<"/[lang]/contact">) {
  const { t, locale } = await getI18n();
  const [profile, sp] = await Promise.all([getCurrentProfile(), searchParams]);
  return (
    <AuthShell title={t.contact.title} subtitle={t.contact.intro} wide>
      <ContactForm
        t={t.contact}
        locale={locale}
        defaults={{ name: profile?.full_name ?? "", email: profile?.email ?? "", topic: isContactTopic(sp.topic) ? sp.topic : "question" }}
      />
      <p className="mt-6 border-t border-cream-200 pt-5 text-sm text-muted">
        {t.contact.orEmail}{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-navy underline">{SUPPORT_EMAIL}</a>
      </p>
    </AuthShell>
  );
}
