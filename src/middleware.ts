import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authRequired, verifySessionToken } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Agent shell can generate Studioroom images with X-Forge-Run-Id (no cookie).
  const isStudioroomGenerate =
    request.method === "POST" &&
    /^\/api\/projects\/[^/]+\/studioroom\/generate$/.test(pathname) &&
    Boolean(request.headers.get("x-forge-run-id")?.trim());

  // Public assets + auth endpoints + health + MCP (Bearer auth) + site previews
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/api/health" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/auth/signup" ||
    pathname === "/api/plans" ||
    pathname === "/api/mcp" ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/oauth/") ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/pricing" ||
    pathname === "/" ||
    isStudioroomGenerate ||
    /^\/api\/projects\/[^/]+\/site(\/|$)/.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Preserve full return path (incl. query) for OAuth consent after login
  if (
    authRequired() &&
    !request.cookies.get(SESSION_COOKIE)?.value &&
    pathname.startsWith("/mcp/oauth/")
  ) {
    const login = new URL("/login", request.url);
    login.searchParams.set(
      "next",
      `${pathname}${request.nextUrl.search || ""}`,
    );
    return NextResponse.redirect(login);
  }

  if (!authRequired()) {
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
  login.searchParams.set(
    "next",
    `${pathname}${request.nextUrl.search || ""}`,
  );
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
