import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDisposableEmail } from "@/lib/disposable-email";
import { requestSubscription, type SignupStatus } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

const Signup = z.object({
  email: z.string().trim().max(254).email(),
  source: z.string().max(40).catch("site"),
});

async function signUp(form: FormData): Promise<SignupStatus> {
  if (form.get("company")) return "sent"; // hidden field: only bots fill it in
  const parsed = Signup.safeParse({ email: form.get("email"), source: form.get("source") });
  if (!parsed.success) return "invalid";
  if (await isDisposableEmail(parsed.data.email)) return "disposable";
  try {
    // An address that is already signed up gets the same answer as a new one.
    return (await requestSubscription(parsed.data.email, parsed.data.source)) === "busy" ? "busy" : "sent";
  } catch (err) {
    console.error("[newsletter] sign-up failed:", err);
    return "failed";
  }
}

/** The form's fetch gets JSON. A plain form post, before scripts load, gets a page. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const status = form ? await signUp(form) : "invalid";
  if (req.headers.get("accept")?.includes("application/json")) return NextResponse.json({ status });
  return NextResponse.redirect(new URL(`/newsletter?status=${status}`, req.nextUrl.origin), 303);
}
