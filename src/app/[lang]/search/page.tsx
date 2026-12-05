import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { ComingSoon } from "@/components/ComingSoon";

// Placeholder — built in a later milestone (see PLAN.md).
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.findCare };
}

export default async function Page() {
  const { t } = await getI18n();
  return <ComingSoon title={t.nav.findCare} />;
}
