import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/forms/AuthForms";
import { redirect } from "next/navigation";
import { getCurrentProfile, homeFor, safeNext, signupPath } from "@/lib/auth";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.login };
}

export default async function LoginPage({ searchParams }: PageProps<"/[lang]/login">) {
  const { t, locale, href } = await getI18n();
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const profile = await getCurrentProfile();
  if (profile && !profile.suspended_at && sp.error !== "link") redirect(next ?? homeFor(profile.role, locale));
  return (
    <AuthShell title={t.auth.loginTitle} subtitle={t.auth.loginSubtitle}>
      <LoginForm
        t={t.auth}
        locale={locale}
        next={next ?? undefined}
        linkError={sp.error === "link"}
        links={{ forgot: href("/forgot-password"), signup: next ? signupPath(locale, next) : href("/signup") }}
      />
    </AuthShell>
  );
}
