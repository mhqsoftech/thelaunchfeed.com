import { NextRequest, NextResponse } from "next/server";
import { cancelSubscription, confirmSubscription } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

/** The confirm and unsubscribe buttons on /newsletter. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") ?? "").slice(0, 64);
  const leaving = form?.get("kind") === "leave";
  const done = token && (await (leaving ? cancelSubscription(token) : confirmSubscription(token)));
  const status = !done ? "expired" : leaving ? "left" : "confirmed";
  return NextResponse.redirect(new URL(`/newsletter?status=${status}`, req.nextUrl.origin), 303);
}
