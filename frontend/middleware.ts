import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Public route prefixes/paths that do not require an active session
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/docs",
  "/organizations",
  "/privacy",
  "/terms",
  "/cookies",
  "/api",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static files, Next internals, public assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/fonts") ||
    pathname.includes(".") // favicon.ico, images, files
  ) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get("ssn_session")?.value || request.cookies.get("ssn_ops")?.value;
  const isPublic =
    pathname === "/" ||
    PUBLIC_PATHS.some((p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`)));

  // If already authenticated and visiting /login, redirect to /dashboard
  if (pathname === "/login" && sessionCookie) {
    const nextUrl = request.nextUrl.searchParams.get("next") || "/dashboard";
    return NextResponse.redirect(new URL(nextUrl, request.url));
  }

  // If unauthenticated and trying to access a protected app route, redirect to /login
  if (!isPublic && !sessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
