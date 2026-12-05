import Link from "next/link";
import { getI18n } from "@/i18n/dictionaries";
import { PawIcon } from "./Logo";

export async function ComingSoon({ title }: { title: string }) {
  const { t, href } = await getI18n();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <PawIcon className="h-14 w-14" />
      <h1 className="mt-6 text-3xl font-extrabold text-navy">{title}</h1>
      <p className="mt-3 text-muted">{t.comingSoon.text}</p>
      <Link href={href("/")} className="mt-8 rounded-full bg-navy px-6 py-3 font-bold text-white hover:bg-navy-700">
        {t.comingSoon.back}
      </Link>
    </div>
  );
}
