import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

function credentialsConfigured() {
  return Boolean(process.env.FORGE_ACCESS_PASSWORD?.trim());
}

export async function middleware(request: NextRequest) {
  if (!credentialsConfigured()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Public assets + auth endpoints + health + shareable static site previews
  // Site URLs are meant to open anywhere (copy/paste) without studio login.
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/api/health" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/auth/logout" ||
    pathname === "/login" ||
    /^\/api\/projects\/[^/]+\/site(\/|$)/.test(pathname)
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const ok = await verifySessionToken(token);

  if (ok) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
