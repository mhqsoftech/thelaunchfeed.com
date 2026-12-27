import React from "react";
import ProfileClientView from "./ProfileClientView";
import { isProfileTab } from "./tabs";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toUserSession } from "@/lib/user-session";
import { listMyProducts } from "@/app/actions/profile";
import { batchHydrateSavedAndUpvoted } from "@/app/actions/interactions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Founder Dashboard & Settings - The Launch Feed",
  description: "Manage your launched products, active 30-day placement subscriptions, upvoted tools, and account settings.",
  robots: {
    index: false,
    follow: false,
  },
};

async function loadDashboard() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [products, { upvotedIds, saved, upvoted }] = await Promise.all([
    listMyProducts(),
    prisma.vote.findMany({ where: { userId: user.id }, select: { productId: true } }).then(async (votes) => {
      const upvotedIds = votes.map((v) => v.productId);
      return { upvotedIds, ...(await batchHydrateSavedAndUpvoted(user.savedProductIds ?? [], upvotedIds)) };
    }),
  ]);
  return { session: toUserSession(user, upvotedIds), products, saved, upvoted };
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  // If this fails, the browser loads the same data itself.
  const initial = await loadDashboard().catch((err) => {
    console.error("[profile] dashboard data failed:", err);
    return null;
  });

  return <ProfileClientView initial={initial} initialTab={isProfileTab(tab) ? tab : "products"} />;
}
