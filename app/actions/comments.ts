"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { commentBlockReason, commentEditBlockReason, VERIFY_EMAIL_MESSAGE } from "@/lib/comment-limits";

const PostSchema = z.object({
  productSlug: z.string().min(1),
  body: z.string().trim().min(1).max(4000),
  parentId: z.string().optional(),
});

const EditSchema = z.object({
  commentId: z.string().min(1).max(64),
  body: PostSchema.shape.body,
});

const ReportSchema = z.object({
  commentId: z.string().min(1).max(64),
  reason: z.string().trim().max(500).optional(),
});

// In-process cache removed: on serverless (Vercel) each lambda instance owns
// its own Map, so an invalidation on one instance does not reach the others
// — users saw stale comments until the TTL elapsed. Rely on Next's per-path
// revalidation via revalidatePath() at the call sites instead.
export async function invalidateCommentsCache(_slug?: string) {
  return;
}

export async function listCommentsForSlug(productSlug: string) {
  const normSlug = productSlug.toLowerCase().trim();

  const product = await prisma.product.findUnique({
    where: { slug: normSlug },
    select: {
      ownerId: true,
      owner: { select: { id: true, username: true } },
      makers: { select: { userId: true } },
    },
  });

  const founderIds = new Set<string>();
  if (product) {
    if (product.ownerId) founderIds.add(product.ownerId);
    if (product.owner?.id) founderIds.add(product.owner.id);
    for (const m of product.makers || []) {
      if (m.userId) founderIds.add(m.userId);
    }
  }

  const rows = await prisma.comment.findMany({
    where: {
      product: { slug: normSlug },
      isDeleted: false,
      // A demo account an admin has hidden (app/actions/seed.ts).
      NOT: { user: { isSeed: true, isProfilePublic: false } },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, parentId: true, body: true, createdAt: true, editedAt: true, isFlagged: true, userId: true,
      user: {
        select: {
          id: true,
          name: true,
          username: true,
          image: true,
          isProfilePublic: true,
          _count: { select: { products: { where: { status: "LIVE", launchedAt: { lte: new Date() } } } } },
        },
      },
    },
  });

  const result = rows.map((r) => ({
    id: r.id, body: r.body, createdAt: r.createdAt, editedAt: r.editedAt, userId: r.userId, parentId: r.parentId, isFlagged: r.isFlagged,
    userName: r.user.name || r.user.username,
    userHandle: `@${r.user.username}`,
    userImage: r.user.image,
    isFounder: founderIds.has(r.userId) || founderIds.has(r.user.id),
    hasFounderPage: r.user.isProfilePublic && r.user._count.products > 0,
  }));

  return result;
}

// Expected failures are returned, not thrown: Next.js hides thrown messages
// from the browser in production.
export type CommentResult = { error: string } | { id: string };

export async function postComment(input: z.infer<typeof PostSchema>): Promise<CommentResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in again to comment." };
  if (!user.emailVerified) return { error: VERIFY_EMAIL_MESSAGE };
  const parsed = PostSchema.safeParse(input);
  if (!parsed.success) return { error: "Comments must be between 1 and 4,000 characters." };
  const { productSlug, body, parentId } = parsed.data;

  const product = await prisma.product.findUnique({
    where: { slug: productSlug },
    select: { id: true, status: true, ownerId: true, makers: { select: { userId: true } } },
  });
  if (!product || product.status !== "LIVE") return { error: "This product isn't open for comments." };
  const isFounder = product.ownerId === user.id || product.makers.some((m) => m.userId === user.id);

  const result = await prisma.$transaction(async (tx): Promise<CommentResult> => {
    if (parentId) {
      const parent = await tx.comment.findUnique({
        where: { id: parentId },
        select: { productId: true, parentId: true, isDeleted: true },
      });
      if (!parent || parent.isDeleted || parent.parentId || parent.productId !== product.id) {
        return { error: "The comment you're replying to is no longer available." };
      }
    }
    const error = await commentBlockReason(tx, user, { body, productId: product.id, isFounder });
    if (error) return { error };

    const comment = await tx.comment.create({
      data: { productId: product.id, userId: user.id, body, parentId },
      select: { id: true },
    });
    await tx.product.update({ where: { id: product.id }, data: { commentCount: { increment: 1 } } });
    return comment;
  });

  if ("id" in result) revalidatePath(`/product/${productSlug}`);
  return result;
}

/** Authors can change their own comments; the page then shows the edit date. */
export async function editComment(input: z.infer<typeof EditSchema>): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in again to edit your comment." };
  if (!user.emailVerified) return { error: VERIFY_EMAIL_MESSAGE };
  const parsed = EditSchema.safeParse(input);
  if (!parsed.success) return { error: "Comments must be between 1 and 4,000 characters." };
  const { commentId, body } = parsed.data;

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: {
      userId: true, body: true, isDeleted: true, productId: true,
      product: { select: { slug: true, status: true } },
    },
  });
  if (!comment || comment.isDeleted || comment.userId !== user.id) return { error: "You can only edit your own comments." };
  if (comment.product.status !== "LIVE") return { error: "This product isn't open for comments." };
  if (comment.body === body) return {};

  const error = await prisma.$transaction(async (tx) => {
    const blocked = await commentEditBlockReason(tx, user.id, { commentId, body, productId: comment.productId });
    if (blocked) return blocked;
    // Reported text stays as it was reported until a moderator has seen it.
    const { count } = await tx.comment.updateMany({
      where: { id: commentId, userId: user.id, isDeleted: false, isFlagged: false },
      data: { body, editedAt: new Date() },
    });
    return count ? null : "This comment was reported, so it can't be edited until a moderator reviews it.";
  });
  if (error) return { error };

  revalidatePath(`/product/${comment.product.slug}`);
  return {};
}

const MAX_REPORTS_PER_DAY = 20;

export async function reportComment(commentId: string, reason?: string): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in again to report comments." };
  if (!user.emailVerified) return { error: VERIFY_EMAIL_MESSAGE };
  const parsed = ReportSchema.safeParse({ commentId, reason });
  if (!parsed.success) return { error: "That report couldn't be sent." };

  const reports = await prisma.commentFlag.count({
    where: { raisedById: user.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (reports >= MAX_REPORTS_PER_DAY) return { error: "You've reached today's report limit." };

  // upsert flag row so we don't double-count per reporter
  await prisma.$transaction([
    prisma.commentFlag.upsert({
      where: { commentId_raisedById: { commentId, raisedById: user.id } },
      create: { commentId, raisedById: user.id, reason: parsed.data.reason },
      update: { reason: parsed.data.reason },
    }),
    prisma.comment.update({
      where: { id: commentId },
      data: { isFlagged: true },
    }),
  ]);
  revalidatePath("/admin");
  return {};
}

/* ─────────── moderation ─────────── */

export async function listFlaggedComments() {
  await requireAdmin();
  return prisma.comment.findMany({
    where: { isFlagged: true, isDeleted: false },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true, username: true, email: true } },
      product: { select: { slug: true, name: true } },
      flags: {
        include: { raisedBy: { select: { email: true, username: true } } },
      },
    },
  });
}

export async function dismissFlags(commentId: string): Promise<void> {
  await requireAdmin();
  await prisma.$transaction([
    prisma.commentFlag.updateMany({
      where: { commentId, resolvedAt: null },
      data: { resolvedAt: new Date(), resolution: "DISMISSED" },
    }),
    prisma.comment.update({
      where: { id: commentId },
      data: { isFlagged: false },
    }),
  ]);
  revalidatePath("/admin");
}

export async function deleteFlaggedComment(commentId: string): Promise<void> {
  await requireAdmin();
  const c = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { productId: true, product: { select: { slug: true } } },
  });
  await prisma.$transaction([
    prisma.commentFlag.updateMany({
      where: { commentId, resolvedAt: null },
      data: { resolvedAt: new Date(), resolution: "DELETED" },
    }),
    prisma.comment.update({
      where: { id: commentId },
      data: { isDeleted: true, isFlagged: false },
    }),
    ...(c?.productId
      ? [
          prisma.product.update({
            where: { id: c.productId },
            data: { commentCount: { decrement: 1 } },
          }),
        ]
      : []),
  ]);
  if (c?.product?.slug) {
    invalidateCommentsCache(c.product.slug);
    revalidatePath(`/product/${c.product.slug}`);
  }
  revalidatePath("/admin");
}
