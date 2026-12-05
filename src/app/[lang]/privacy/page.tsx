import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { MarkdownPage } from "@/components/MarkdownPage";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.legal.privacy };
}

export default function Page() {
  return <MarkdownPage page="privacy" />;
}
