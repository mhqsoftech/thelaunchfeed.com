import { NextRequest, NextResponse } from "next/server";
import { cancelSubscription } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

const tokenOf = (req: NextRequest) => (req.nextUrl.searchParams.get("token") || "").slice(0, 64);

/** The mail app's own unsubscribe button (RFC 8058 one-click). */
export async function POST(req: NextRequest) {
  const token = tokenOf(req);
  if (token) await cancelSubscription(token);
  return new NextResponse(null, { status: 200 });
}

/** Opened in a browser: ask first, because link scanners open links too. */
export async function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/newsletter?leave=${encodeURIComponent(tokenOf(req))}`, req.nextUrl.origin));
}
