import Link from "next/link";
import { Suspense } from "react";
import { getI18n } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Logo } from "./Logo";
import { MobileMenu } from "./MobileMenu";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { InboxLink } from "./messages/InboxLink";
import { createClient } from "@/lib/supabase/server";

type NavLink = { href: string; label: string };

export async function Header() {
  const { t, href, locale } = await getI18n();

  const links: NavLink[] = [
    { href: href("/search"), label: t.nav.findCare },
    { href: href("/how-it-works"), label: t.nav.howItWorks },
    { href: href("/about"), label: t.nav.about },
    { href: href("/contact"), label: t.nav.contact },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-cream-200 bg-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4">
        <Link href={href("/")} aria-label="Fluffcy home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-5 whitespace-nowrap text-sm font-semibold text-navy xl:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-mint-600">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher current={locale} />
          {/* Depends on who is logged in, so it streams in after the static page */}
          <Suspense fallback={<div className="h-10 w-24 xl:w-44" />}>
            <HeaderActions links={links} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function HeaderActions({ links }: { links: NavLink[] }) {
  const { t, href, locale } = await getI18n();
  const profile = await getCurrentProfile();
  let unread = 0;
  if (profile) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("unread_total");
    unread = typeof data === "number" ? data : 0;
  }
  const inbox = (className: string) =>
    profile ? <InboxLink href={href("/inbox")} label={t.nav.inbox} initial={unread} className={className} /> : null;

  const userLinks: NavLink[] = profile
    ? [
        profile.role === "owner"
          ? { href: href("/pets"), label: t.nav.myPets }
          : { href: href("/dashboard"), label: t.nav.dashboard },
        { href: href("/bookings"), label: t.nav.bookings },
        { href: href("/account"), label: t.nav.account },
        ...(profile.is_admin ? [{ href: "/admin", label: t.nav.admin }] : []),
      ]
    : [];

  const logoutButton = (className: string) => (
    <form action={logout}>
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className={className}>{t.nav.logout}</button>
    </form>
  );

  return (
    <>
      <div className="hidden items-center gap-1 whitespace-nowrap xl:flex">
        {profile ? (
          <>
            {inbox("rounded-full px-3 py-2 text-sm font-semibold text-navy hover:bg-cream-200")}
            {userLinks.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-full px-3 py-2 text-sm font-semibold text-navy hover:bg-cream-200">
                {l.label}
              </Link>
            ))}
            {logoutButton("rounded-full border border-navy/20 px-4 py-2 text-sm font-semibold text-navy hover:bg-cream-200")}
          </>
        ) : (
          <>
            <Link href={href("/login")} className="rounded-full px-3 py-2 text-sm font-semibold text-navy hover:bg-cream-200">
              {t.nav.login}
            </Link>
            <Link href={href("/signup")} className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700">
              {t.nav.signup}
            </Link>
          </>
        )}
      </div>

      {/* Phone: Inbox (with badge) stays visible next to the menu */}
      <div className="flex items-center gap-1 sm:gap-2 xl:hidden">
        {inbox("rounded-full px-1.5 py-2 text-sm font-semibold text-navy sm:px-3")}
      {/* Mobile menu (works without JavaScript; closes itself after a tap) */}
      <MobileMenu label={t.nav.menu}>
          {[...links, ...userLinks].map((l) => (
            <Link key={l.href} href={l.href} className="block rounded-xl px-3 py-2 font-semibold text-navy hover:bg-cream">
              {l.label}
            </Link>
          ))}
          <hr className="my-2 border-cream-200" />
          {profile ? (
            logoutButton("block w-full rounded-xl px-3 py-2 text-left font-semibold text-navy hover:bg-cream")
          ) : (
            <>
              <Link href={href("/login")} className="block rounded-xl px-3 py-2 font-semibold text-navy hover:bg-cream">
                {t.nav.login}
              </Link>
              <Link href={href("/signup")} className="mt-1 block rounded-xl bg-navy px-3 py-2 text-center font-semibold text-white">
                {t.nav.signup}
              </Link>
            </>
          )}
      </MobileMenu>
      </div>
    </>
  );
}
