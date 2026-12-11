import type { Metadata } from "next";
import { Suspense } from "react";
import { getI18n } from "@/i18n/dictionaries";
import { AuthShell } from "@/components/AuthShell";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.confirmTitle, robots: { index: false } };
}

// Landing page for links in our emails (verify email, reset password). The link itself does
// nothing; the button below uses the one-time token. See src/app/api/auth/confirm/route.ts.
export default async function ConfirmPage({ searchParams }: PageProps<"/[lang]/confirm">) {
  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.confirmTitle}>
      <Suspense>
        <ConfirmForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function ConfirmForm({ searchParams }: { searchParams: PageProps<"/[lang]/confirm">["searchParams"] }) {
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const tokenHash = String(sp.token_hash ?? "");
  const type = String(sp.type ?? "");
  const recovery = type === "recovery";
  return (
    <form action="/api/auth/confirm" method="post" className="mt-2 space-y-5 text-center">
      <p className="text-5xl" aria-hidden="true">{recovery ? "🔑" : "📬"}</p>
      <p>{recovery ? t.auth.confirmRecoveryText : t.auth.confirmEmailText}</p>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className="w-full rounded-full bg-navy px-6 py-3 font-bold text-white transition hover:bg-navy-700">
        {recovery ? t.auth.confirmRecoveryButton : t.auth.confirmEmailButton}
      </button>
    </form>
  );
}
