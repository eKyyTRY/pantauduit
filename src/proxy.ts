import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/supabase/auth";

const PUBLIC_PATHS = new Set(["/", "/login", "/register", "/forgot-password", "/reset-password", "/telegram-app"]);
const AUTH_PATHS = new Set(["/login", "/register"]);

function redirectWithCookies(target: URL, source: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(target);
  source.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/telegram-app") return NextResponse.next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookieOptions: {
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Jangan menyisipkan logika lain di antara createServerClient dan verifikasi sesi agar refresh cookie tidak terputus.
  let hasUser = false;
  try {
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (!claimsError && typeof claimsData?.claims?.sub === "string" && claimsData.claims.sub) {
      hasUser = true;
    } else {
      const { data } = await supabase.auth.getUser();
      hasUser = Boolean(data.user);
    }
  } catch {
    hasUser = false;
  }

  const isPublic = PUBLIC_PATHS.has(pathname);

  if (!hasUser && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const nextPath = safeNextPath(`${pathname}${search}`);
    if (nextPath) loginUrl.searchParams.set("next", nextPath);
    return redirectWithCookies(loginUrl, response);
  }

  if (hasUser && AUTH_PATHS.has(pathname)) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return redirectWithCookies(dashboardUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|auth|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff2?)$).*)",
  ],
};
