import Markdown from "react-markdown";
import { getI18n } from "@/i18n/dictionaries";
import { getContent, type ContentPage } from "@/lib/content";

export async function MarkdownPage({ page }: { page: ContentPage }) {
  const { locale } = await getI18n();
  const source = await getContent(locale, page);
  return (
    <article className="prose-fluffcy mx-auto max-w-3xl px-4 py-12">
      <Markdown>{source}</Markdown>
    </article>
  );
}
