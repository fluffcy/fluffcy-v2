import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "@/components/forms/AuthForms";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={t.auth.forgotText}>
      <ForgotForm t={t.auth} />
    </AuthShell>
  );
}
