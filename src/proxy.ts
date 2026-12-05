import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

// English lives at "/..." while the app folder is "app/[lang]/...".
// - "/about"     → served from /en/about (rewrite, URL stays "/about")
// - "/en/about"  → redirected to "/about" so there is one public URL per page
// - "/el/about"  → passed through once Greek is enabled
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split("/")[1];

  if (firstSegment === defaultLocale) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(defaultLocale.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }

  if (isLocale(firstSegment)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next internals, API routes and files with an extension (images, icons…)
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
