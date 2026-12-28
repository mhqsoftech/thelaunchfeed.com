/**
 * Putting a product live outside the daily batch: the admin "Publish now"
 * button and paid launches, which go live as soon as payment is confirmed.
 */

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { publishSubmission, type PublishResult } from "@/lib/publish";
import { revalidateBoards } from "@/lib/revalidate-boards";

/**
 * Social broadcast, founder email and search indexing for one new product.
 * They run as background jobs, deduplicated so nothing is ever sent twice.
 */
export async function announceLaunch({ productId, slug }: { productId: string; slug: string }): Promise<void> {
  const { emit } = await import("@/lib/jobs");
  await emit("broadcast.launches", { productIds: [productId] }, { dedupeKey: `broadcast.launches:now:${productId}` });
  await emit("product.launched", { productId }, { dedupeKey: `product.launched:${productId}` });

  revalidatePath("/admin");
  revalidateBoards();
  revalidatePath("/founders");
  revalidatePath("/category");
  revalidatePath("/profile");
  revalidatePath(`/product/${slug}`);
  revalidatePath(`/badges/${slug}`);
}

/**
 * Publish a paid launch right away. Never throws: the payment has already been
 * taken, and the row is due now, so the every-minute publisher retries it.
 */
export async function launchPaidSubmission(submissionId: string, slotId: string): Promise<PublishResult | null> {
  try {
    const res = await publishSubmission(submissionId);
    if (res.status === "published") {
      await announceLaunch(res);
    } else if (res.status === "already-published" && res.productId) {
      // The scheduler published it before the placement row existed.
      await prisma.featuredSlot.updateMany({ where: { id: slotId, productId: null }, data: { productId: res.productId } });
    }
    return res;
  } catch (err) {
    console.error(`[launch] paid submission ${submissionId} not published yet:`, err);
    return null;
  }
}
