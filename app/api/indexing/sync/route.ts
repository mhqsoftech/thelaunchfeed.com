import { NextRequest, NextResponse } from "next/server";
import { runIndexingSync } from "@/lib/indexing";
import { headers } from "next/headers";
import { auth } from "@/lib/better-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // 1. Check authorization via Bearer token, Cron Secret, or the configured
    // IndexNow key alias used by older deployments.
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const cronSecret = process.env.CRON_SECRET?.trim();
    const indexingKey = process.env.WEB_INDEXING_API_KEY?.trim();

    let authorized = false;

    if (cronSecret && token === cronSecret) {
      authorized = true;
    } else if (indexingKey && token === indexingKey) {
      authorized = true;
    } else {
      // Check admin session
      const reqHeaders = await headers();
      const session = await auth.api.getSession({ headers: reqHeaders });
      if (session?.user?.role === "ADMIN") {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }

    // An external pinger is automatic: it respects Pause and sends only due URLs.
    const summary = await runIndexingSync({ source: "endpoint", respectPause: true });

    return NextResponse.json({
      success: true,
      summary,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

// GET intentionally omitted. Cron callers use bearer tokens on POST; browser
// admins go through the admin UI (also POST). Exposing GET turned this into a
// CSRF handle — any page with <img src="…/api/indexing/sync"> could trigger
// automatic IndexNow submissions from the signed-in admin's browser.
export async function GET() {
  return NextResponse.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers: { Allow: "POST" } });
}
