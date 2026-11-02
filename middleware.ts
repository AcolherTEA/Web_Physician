import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_HINT_COOKIE } from "@/lib/auth-cookie-names";

const PUBLIC_PREFIXES = ["/login", "/register", "/forgot-password", "/api/auth"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // AUTH-004: gate de rota no edge — cookie de hint (sem expor refresh ao JS).
  const hint = request.cookies.get(SESSION_HINT_COOKIE)?.value;
  if (!hint && !pathname.startsWith("/api/")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
