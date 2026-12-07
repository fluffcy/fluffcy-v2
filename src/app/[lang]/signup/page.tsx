import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { SignupForm } from "@/components/forms/AuthForms";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.signup };
}

export default async function SignupPage() {
  const { t, locale, href } = await getI18n();
  return (
    <AuthShell title={t.auth.signupTitle} subtitle={t.auth.signupSubtitle} wide>
      <SignupForm
        t={t.auth}
        locale={locale}
        links={{ terms: href("/terms"), privacy: href("/privacy"), login: href("/login") }}
      />
    </AuthShell>
  );
}
