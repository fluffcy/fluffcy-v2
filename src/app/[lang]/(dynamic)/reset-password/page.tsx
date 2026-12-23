import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { NewPasswordForm } from "@/components/forms/AuthForms";
import { getCurrentProfile, homeFor } from "@/lib/auth";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.resetTitle };
}

// Reached from the reset-password email: the link logs the user in, then they pick a new password.
export default async function ResetPasswordPage() {
  const { t, locale, href } = await getI18n();
  const profile = await getCurrentProfile();
  if (!profile) redirect(`${href("/login")}?error=link`);
  return (
    <AuthShell title={t.auth.resetTitle}>
      <NewPasswordForm
        t={t.auth}
        mode="reset"
        buttonLabel={t.auth.resetButton}
        successText={t.auth.resetDone}
        continueHref={homeFor(profile.role, locale)}
        continueLabel={profile.role === "owner" ? t.nav.myPets : t.nav.dashboard}
      />
    </AuthShell>
  );
}
