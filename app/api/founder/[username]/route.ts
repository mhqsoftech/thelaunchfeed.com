import { NextResponse } from "next/server";
import { buildFounderViewWithSuggested } from "@/lib/queries/founderView";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username } = await params;
  const clean = username.trim();
  // The signed-in owner can preview their own page even before it is public
  // (no live product yet); everyone else gets 404 until it is.
  const viewer = await getCurrentUser().catch(() => null);
  const built = await buildFounderViewWithSuggested(clean, 6, viewer?.id);
  if (!built) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(built, { headers: { "Cache-Control": "private, no-store" } });
}
