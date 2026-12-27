import { NextRequest, NextResponse } from "next/server";
import { REFERRAL_COOKIE, REFERRAL_DAYS, isReferralName } from "@/lib/referrals";

/** Referral link: remembers who sent the visitor, then opens the launch form. */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, context: { params: Promise<{ username: string }> }) {
  const username = decodeURIComponent((await context.params).username).replace(/^@/, "");
  const res = NextResponse.redirect(new URL("/submit", req.nextUrl.origin), {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
  if (isReferralName(username)) {
    res.cookies.set(REFERRAL_COOKIE, username, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: REFERRAL_DAYS * 24 * 60 * 60,
      path: "/",
    });
  }
  return res;
}
