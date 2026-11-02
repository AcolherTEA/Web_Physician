import { NextResponse } from "next/server";

import {
  REFRESH_COOKIE,
  SESSION_HINT_COOKIE,
  refreshCookieOptions,
  sessionHintCookieOptions,
} from "@/lib/auth-cookies";

const CLIENT_ID = "web-physician";

function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
}

/** BFF: logout no backend + limpa cookies. */
export async function POST(request: Request) {
  const auth = request.headers.get("authorization");
  try {
    await fetch(`${apiBase()}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        "X-Client-Id": CLIENT_ID,
        ...(auth ? { Authorization: auth } : {}),
      },
    });
  } catch {
    /* limpa cookies mesmo assim */
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(REFRESH_COOKIE, "", { ...refreshCookieOptions(0), maxAge: 0 });
  res.cookies.set(SESSION_HINT_COOKIE, "", { ...sessionHintCookieOptions(0), maxAge: 0 });
  return res;
}
