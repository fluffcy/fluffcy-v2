import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { SignupForm } from "@/components/forms/AuthForms";
import { getCurrentProfile, homeFor } from "@/lib/auth";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.signup };
}

export default async function SignupPage() {
  const { t, locale, href } = await getI18n();
  const profile = await getCurrentProfile();

  // Already logged in (e.g. "Become a carer" in the footer): a second sign-up form makes no sense.
  if (profile) {
    const a = t.auth.already;
    const owner = profile.role === "owner";
    return (
      <AuthShell title={a.title}>
        <div className="space-y-5 text-center">
          <p>{a.text.replace("{name}", profile.full_name.split(" ")[0]).replace("{role}", t.auth.roles[profile.role].name)}</p>
          <Link href={homeFor(profile.role, locale)} className="inline-block rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">
            {owner ? t.nav.myPets : t.nav.dashboard}
          </Link>
          {owner && (
            <div className="border-t border-cream-200 pt-5 text-sm">
              <h2 className="text-base font-bold text-navy">{a.carerTitle}</h2>
              <p className="mt-1 text-muted">{a.carerText}</p>
              <Link href={`${href("/contact")}?topic=carer`} className="mt-3 inline-block font-semibold text-navy underline">{a.carerCta}</Link>
            </div>
          )}
        </div>
      </AuthShell>
    );
  }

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
