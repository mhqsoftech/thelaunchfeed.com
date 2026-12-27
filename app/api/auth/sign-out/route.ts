import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dashboards } from "@/lib/dashboard-urls";
import { appSessionTokens, expiredSessionCookies, readSessionCookie } from "@/lib/session-cookies";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// A GET from another site must never sign a user out.
export async function GET() {
  return NextResponse.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers: { Allow: "POST" } });
}

export async function POST() {
  const token = readSessionCookie(await cookies());
  const tokens = token ? appSessionTokens(token) : [];
  let revoked = true;
  if (tokens.length) {
    try {
      await prisma.session.deleteMany({ where: { token: { in: tokens } } });
    } catch {
      // Still expire the browser cookies if the session store is unavailable.
      revoked = false;
    }
  }

  const response = NextResponse.json({ success: revoked }, { status: revoked ? 200 : 503 });
  const { cookieDomain } = dashboards;
  for (const cookie of [...expiredSessionCookies(), ...(cookieDomain ? expiredSessionCookies(cookieDomain) : [])]) {
    response.headers.append("Set-Cookie", cookie);
  }

  return response;
}
