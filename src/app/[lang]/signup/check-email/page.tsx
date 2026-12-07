import type { Metadata } from "next";
import { Suspense } from "react";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";
import { ResendButton } from "@/components/forms/AuthForms";
import type { Dictionary } from "@/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.checkEmailTitle };
}

export default async function CheckEmailPage({ searchParams }: PageProps<"/[lang]/signup/check-email">) {
  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.checkEmailTitle}>
      <p className="text-center text-5xl" aria-hidden="true">📬</p>
      <Suspense>
        <EmailDetails t={t.auth} searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function EmailDetails({
  t,
  searchParams,
}: {
  t: Dictionary["auth"];
  searchParams: PageProps<"/[lang]/signup/check-email">["searchParams"];
}) {
  const email = String((await searchParams).email ?? "");
  const [before, after] = t.checkEmailText.split("{email}");
  return (
    <div className="mt-4 space-y-4 text-center">
      <p>
        {before}
        <strong className="text-navy">{email || "…"}</strong>
        {after}
      </p>
      <p className="text-sm text-muted">{t.checkEmailHint}</p>
      {email && <ResendButton t={t} email={email} />}
    </div>
  );
}
