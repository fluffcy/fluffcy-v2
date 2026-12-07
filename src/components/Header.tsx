import Link from "next/link";
import { Suspense } from "react";
import { getI18n } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Logo } from "./Logo";

type NavLink = { href: string; label: string };

export async function Header() {
  const { t, href } = await getI18n();

  const links: NavLink[] = [
    { href: href("/search"), label: t.nav.findCare },
    { href: href("/how-it-works"), label: t.nav.howItWorks },
    { href: href("/about"), label: t.nav.about },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-cream-200 bg-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href={href("/")} aria-label="Fluffcy home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-semibold text-navy md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-mint-600">
              {l.label}
            </Link>
          ))}
        </nav>

        {/* Depends on who is logged in, so it streams in after the static page */}
        <Suspense fallback={<div className="h-10 w-24 md:w-44" />}>
          <HeaderActions links={links} />
        </Suspense>
      </div>
    </header>
  );
}

async function HeaderActions({ links }: { links: NavLink[] }) {
  const { t, href, locale } = await getI18n();
  const profile = await getCurrentProfile();

  const userLinks: NavLink[] = profile
    ? [
        profile.role === "owner"
          ? { href: href("/pets"), label: t.nav.myPets }
          : { href: href("/dashboard"), label: t.nav.dashboard },
        { href: href("/account"), label: t.nav.account },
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
      <div className="hidden items-center gap-2 md:flex">
        {profile ? (
          <>
            {userLinks.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-full px-4 py-2 text-sm font-semibold text-navy hover:bg-cream-200">
                {l.label}
              </Link>
            ))}
            {logoutButton("rounded-full border border-navy/20 px-4 py-2 text-sm font-semibold text-navy hover:bg-cream-200")}
          </>
        ) : (
          <>
            <Link href={href("/login")} className="rounded-full px-4 py-2 text-sm font-semibold text-navy hover:bg-cream-200">
              {t.nav.login}
            </Link>
            <Link href={href("/signup")} className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700">
              {t.nav.signup}
            </Link>
          </>
        )}
      </div>

      {/* Mobile menu (works without JavaScript) */}
      <details className="group relative md:hidden">
        <summary className="flex cursor-pointer list-none items-center rounded-full border border-navy/20 px-3 py-2 text-sm font-semibold text-navy [&::-webkit-details-marker]:hidden">
          {t.nav.menu}
        </summary>
        <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-cream-200 bg-white p-2 shadow-lg">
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
        </div>
      </details>
    </>
  );
}
