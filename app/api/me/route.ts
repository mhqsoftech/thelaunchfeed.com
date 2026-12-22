import { NextResponse } from "next/server";
import { resolveCurrentUser, isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/me
 * Returns the current signed-in user in the client-side UserSession shape
 * (see app/data.ts). The client SessionBridge fetches this once on mount
 * and hydrates localStorage so legacy getStoredSession() callers work
 * against the current app session.
 *
 * 200 { session } when signed in, 200 { session: null } otherwise.
 */
export async function GET() {
  try {
    const u = await resolveCurrentUser();
    if (!u) {
      // Revoked sessions can still have a browser cookie. Failed lookups
      // throw to the 503 handler so the bridge can preserve local state.
      return NextResponse.json({ session: null, unauthenticated: true });
    }

    const votes = await prisma.vote.findMany({
      where: { userId: u.id },
      select: { productId: true },
    });
    const upvotedProductIds = votes.map((v) => v.productId);
    const savedProductIds = u.savedProductIds ?? [];

    const initials = (u.name || u.email)
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

    return NextResponse.json({
      session: {
        id: u.id,
        name: u.name || u.username,
        handle: `@${u.username}`,
        email: u.email,
        role: isAdminUser(u) ? "admin" : "founder",
        avatar: initials || "U",
        image: u.image,
        title: u.title || "",
        bio: u.bio || "",
        revenue: "",
        website: u.websiteUrl || "",
        twitter: u.twitterHandle || "",
        github: u.githubHandle || "",
        apiKey: "",
        savedProductIds,
        upvotedProductIds,
        subscriptions: [],
      },
    });
  } catch (err) {
    console.error("[api:me] Error retrieving session:", err);
    return NextResponse.json({ error: "Temporary server error" }, { status: 503 });
  }
}
