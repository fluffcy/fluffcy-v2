import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { Card } from "@/components/ui";
import { DeleteAccountForm, ProfileForm } from "@/components/forms/AccountForms";
import { NewPasswordForm } from "@/components/forms/AuthForms";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.title };
}

export default async function AccountPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/account"));

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-12">
      <h1 className="text-3xl font-extrabold text-navy">{t.account.title}</h1>

      <Card>
        <h2 className="mb-6 text-xl font-bold text-navy">{t.account.profile}</h2>
        <dl className="mb-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-navy">{t.account.emailLabel}</dt>
            <dd className="text-muted">{profile.email}</dd>
          </div>
          <div>
            <dt className="font-semibold text-navy">{t.account.roleLabel}</dt>
            <dd className="text-muted">{t.auth.roles[profile.role].name}</dd>
          </div>
        </dl>
        <ProfileForm t={{ auth: t.auth, account: t.account }} values={{ full_name: profile.full_name, phone: profile.phone ?? "" }} />
      </Card>

      <Card>
        <h2 className="mb-6 text-xl font-bold text-navy">{t.account.changePassword}</h2>
        <NewPasswordForm t={t.auth} mode="change" forgotHref={href("/forgot-password")} buttonLabel={t.account.changePassword} successText={t.account.passwordSaved} />
      </Card>

      <Card>
        <h2 className="mb-4 text-xl font-bold text-red-700">{t.account.delete.title}</h2>
        <DeleteAccountForm t={t.account.delete} locale={locale} />
      </Card>
    </div>
  );
}
