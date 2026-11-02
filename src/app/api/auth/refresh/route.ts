import { NextResponse } from "next/server";

import {
  REFRESH_COOKIE,
  SESSION_HINT_COOKIE,
  readRefreshCookie,
  refreshCookieOptions,
  sessionHintCookieOptions,
} from "@/lib/auth-cookies";

const CLIENT_ID = "web-physician";

function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
}

/** BFF: refresh usando cookie HttpOnly; devolve só access + user. */
export async function POST() {
  const refreshToken = await readRefreshCookie();
  if (!refreshToken) {
    return NextResponse.json(
      { error: "INVALID_REFRESH_TOKEN", message: "Sem sessão" },
      { status: 401 },
    );
  }

  const upstream = await fetch(`${apiBase()}/api/v1/auth/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": CLIENT_ID,
    },
    body: JSON.stringify({ refreshToken }),
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const res = NextResponse.json(data, { status: upstream.status });
    res.cookies.set(REFRESH_COOKIE, "", { ...refreshCookieOptions(0), maxAge: 0 });
    res.cookies.set(SESSION_HINT_COOKIE, "", { ...sessionHintCookieOptions(0), maxAge: 0 });
    return res;
  }

  const nextRefresh = typeof data.refreshToken === "string" ? data.refreshToken : "";
  const { refreshToken: _omit, ...safe } = data as Record<string, unknown>;
  const res = NextResponse.json(safe, { status: 200 });
  if (nextRefresh) {
    res.cookies.set(REFRESH_COOKIE, nextRefresh, refreshCookieOptions());
    res.cookies.set(SESSION_HINT_COOKIE, "1", sessionHintCookieOptions());
  }
  return res;
}
