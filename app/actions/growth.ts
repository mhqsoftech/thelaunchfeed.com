"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { redeemReferralCredit, referralSummary } from "@/lib/referrals";

export async function getMyReferrals() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [summary, products] = await Promise.all([
    referralSummary(user.id),
    prisma.product.findMany({
      where: { ownerId: user.id, status: "LIVE" },
      orderBy: { launchedAt: "desc" },
      select: { id: true, name: true },
    }),
  ]);
  return { username: user.username, ...summary, products };
}

export async function redeemReferralAction(productId: string) {
  const user = await requireUser();
  const result = await redeemReferralCredit(user.id, z.string().min(1).max(64).parse(productId));
  if (result.ok) revalidatePath("/");
  return result;
}

/** The maker decides whether visitors-sent appears on their public results page. */
export async function setShareVisitors(productId: string, share: boolean): Promise<boolean> {
  const user = await requireUser();
  const id = z.string().min(1).max(64).parse(productId);
  const product = await prisma.product.findFirst({ where: { id, ownerId: user.id, status: "LIVE" }, select: { slug: true } });
  if (!product) return false;
  // One key, set in place, so an edit saved at the same moment isn't overwritten.
  await prisma.$executeRaw`
    UPDATE "Product" SET "details" = jsonb_set(COALESCE("details", '{}'::jsonb), '{shareVisitors}', ${share ? "true" : "false"}::jsonb)
     WHERE "id" = ${id}`;
  revalidatePath(`/product/${product.slug}/results`);
  return true;
}
