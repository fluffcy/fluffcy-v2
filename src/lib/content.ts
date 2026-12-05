import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { defaultLocale, type Locale } from "@/i18n/config";

export type ContentPage = "about" | "terms" | "privacy";

/**
 * Long texts (About, Terms, Privacy) live as Markdown files in src/content/<lang>/<page>.md
 * so they're easy to paste and translate. Falls back to English if a translation is missing.
 */
export async function getContent(locale: Locale, page: ContentPage): Promise<string> {
  "use cache"; // files only change on deploy
  const dir = path.join(process.cwd(), "src", "content");
  try {
    return await readFile(path.join(dir, locale, `${page}.md`), "utf8");
  } catch {
    return readFile(path.join(dir, defaultLocale, `${page}.md`), "utf8");
  }
}
