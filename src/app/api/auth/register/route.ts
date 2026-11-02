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

/** BFF: register physician + cookie HttpOnly de refresh. */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  const body = await request.text();
  const upstream = await fetch(
    `${apiBase()}/api/v1/auth/register${qs ? `?${qs}` : ""}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Id": CLIENT_ID,
      },
      body,
    },
  );
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return NextResponse.json(data, { status: upstream.status });
  }

  const refreshToken = typeof data.refreshToken === "string" ? data.refreshToken : "";
  const { refreshToken: _omit, ...safe } = data as Record<string, unknown>;
  const res = NextResponse.json(safe, { status: 200 });
  if (refreshToken) {
    res.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    res.cookies.set(SESSION_HINT_COOKIE, "1", sessionHintCookieOptions());
  }
  return res;
}
