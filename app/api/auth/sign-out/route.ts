import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appSessionTokens, readSessionCookie, sessionCookieNames } from "@/lib/session-cookies";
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
  for (const name of sessionCookieNames) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
  }

  return response;
}
