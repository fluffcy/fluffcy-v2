import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";

export default async function NotFound() {
  const { t, href } = await getI18n();
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-6xl" aria-hidden="true">🐾</p>
      <h1 className="mt-6 text-3xl font-extrabold text-navy">{t.notFound.title}</h1>
      <p className="mt-3 text-muted">{t.notFound.text}</p>
      <Link href={href("/")} className="mt-8 inline-block rounded-full bg-navy px-6 py-3 font-bold text-white">
        {t.notFound.back}
      </Link>
    </div>
  );
}
