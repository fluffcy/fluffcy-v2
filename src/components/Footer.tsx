import Link from "next/link";
import { CookieSettingsButton } from "@/components/Tracking";
import { getI18n } from "@/i18n/dictionaries";
import { cacheLife } from "next/cache";
import { Logo } from "./Logo";

async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function Footer() {
  const { t, href } = await getI18n();
  const year = await currentYear();

  return (
    <footer className="mt-16 border-t border-cream-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted">{t.footer.tagline}</p>
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-navy">{t.footer.company}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href={href("/about")} className="hover:text-mint-600">{t.nav.about}</Link></li>
            <li><Link href={href("/how-it-works")} className="hover:text-mint-600">{t.nav.howItWorks}</Link></li>
            <li><Link href={href("/safety")} className="hover:text-mint-600">{t.nav.safety}</Link></li>
            <li><Link href={href("/contact")} className="hover:text-mint-600">{t.nav.contact}</Link></li>
            <li><Link href={href("/signup")} className="hover:text-mint-600">{t.nav.becomeCarer}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-navy">{t.footer.legal}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href={href("/terms")} className="hover:text-mint-600">{t.footer.terms}</Link></li>
            <li><Link href={href("/privacy")} className="hover:text-mint-600">{t.footer.privacy}</Link></li>
            <li><CookieSettingsButton label={t.cookies.settings} /></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-cream-200 py-4 text-center text-xs text-muted">
        © {year} Fluffcy. {t.footer.rights}
      </div>
    </footer>
  );
}
