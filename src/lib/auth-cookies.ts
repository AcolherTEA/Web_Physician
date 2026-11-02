import { cookies } from "next/headers";

import { REFRESH_COOKIE, SESSION_HINT_COOKIE } from "@/lib/auth-cookie-names";

export { REFRESH_COOKIE, SESSION_HINT_COOKIE };

const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // 30d

export function refreshCookieOptions(maxAge = REFRESH_MAX_AGE) {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function sessionHintCookieOptions(maxAge = REFRESH_MAX_AGE) {
  return {
    httpOnly: false as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function readRefreshCookie(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(REFRESH_COOKIE)?.value ?? null;
}
