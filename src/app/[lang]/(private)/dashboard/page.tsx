import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/dictionaries";
import { requireProfile } from "@/lib/auth";
import { Card } from "@/components/ui";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.title };
}

export default async function DashboardPage() {
  const { t, locale, href } = await getI18n();
  const profile = await requireProfile(locale, href("/dashboard"));
  if (profile.role === "owner") redirect(href("/pets"));

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12">
      <h1 className="text-3xl font-extrabold text-navy">
        {t.dashboard.hello.replace("{name}", profile.full_name.split(" ")[0])}
      </h1>
      <Card>
        <h2 className="text-xl font-bold text-navy">{t.dashboard.createListingTitle}</h2>
        <p className="mt-2 text-muted">{t.dashboard.createListingText}</p>
        <Link href={href("/dashboard/listings/new")} className="mt-6 inline-block rounded-full bg-mint px-6 py-3 font-bold text-navy hover:bg-mint-600">
          {t.dashboard.createListingTitle}
        </Link>
      </Card>
    </div>
  );
}
