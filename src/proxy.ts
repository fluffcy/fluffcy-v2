import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { defaultLocale, isLocale } from "@/i18n/config";

// 1) Language routing — English lives at "/..." while the app folder is "app/[lang]/...".
//    "/about" → served from /en/about (rewrite) · "/en/about" → redirect to "/about" · "/el/about" → as is
// 2) Keeps the Supabase login session fresh (refreshes the auth cookies when needed).
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split("/")[1];

  if (firstSegment === defaultLocale) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(defaultLocale.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }

  const rewriteUrl = isLocale(firstSegment) ? null : request.nextUrl.clone();
  if (rewriteUrl) rewriteUrl.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  const makeResponse = () =>
    rewriteUrl ? NextResponse.rewrite(rewriteUrl, { request }) : NextResponse.next({ request });

  let response = makeResponse();

  // Only talk to Supabase when the visitor has a session cookie.
  if (request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (toSet) => {
            toSet.forEach(({ name, value }) => request.cookies.set(name, value));
            response = makeResponse();
            toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          },
        },
      },
    );
    await supabase.auth.getClaims();
  }

  return response;
}

export const config = {
  // Skip Next internals, API routes and files with an extension (images, icons…)
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
