"use server";

import { invalidateFoundersCache } from "@/lib/queries/founders";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { invalidateFeedCache } from "@/lib/queries/products";
import { invalidateSlotsCache } from "@/lib/queries/slots";

export type DatabaseStatus = {
  productsCount: number;
  liveProductsCount: number;
  archivedProductsCount: number;
  submissionsCount: number;
  usersCount: number;
  votesCount: number;
  commentsCount: number;
  categoriesCount: number;
  delistedSections: string[];
};

import { ALL_SECTIONS } from "@/lib/sections";

/**
 * Get current counts across the database and active delisted sections.
 */
export async function getDatabaseStatus(): Promise<DatabaseStatus> {
  await requireAdmin();

  try {
    const [
      productsCount,
      liveProductsCount,
      archivedProductsCount,
      submissionsCount,
      usersCount,
      votesCount,
      commentsCount,
      categoriesCount,
      delistRow,
    ] = await Promise.all([
      prisma.product.count().catch(() => 0),
      prisma.product.count({ where: { status: "LIVE" } }).catch(() => 0),
      prisma.product.count({ where: { status: "ARCHIVED" } }).catch(() => 0),
      prisma.submission.count().catch(() => 0),
      prisma.user.count().catch(() => 0),
      prisma.vote.count().catch(() => 0),
      prisma.comment.count().catch(() => 0),
      prisma.category.count().catch(() => 0),
      prisma.appSetting.findUnique({ where: { key: "feed.delisted_sections" } }).catch(() => null),
    ]);

    const delistedSections: string[] = Array.isArray(delistRow?.value)
      ? (delistRow.value as string[])
      : [];

    return {
      productsCount,
      liveProductsCount,
      archivedProductsCount,
      submissionsCount,
      usersCount,
      votesCount,
      commentsCount,
      categoriesCount,
      delistedSections,
    };
  } catch (e) {
    console.error("[getDatabaseStatus] error:", e);
    return {
      productsCount: 0,
      liveProductsCount: 0,
      archivedProductsCount: 0,
      submissionsCount: 0,
      usersCount: 0,
      votesCount: 0,
      commentsCount: 0,
      categoriesCount: 0,
      delistedSections: [],
    };
  }
}

/**
 * Toggles delisting/hiding for a specific section (e.g. "daily", "weekly", "monthly", "yearly", "alltime", "categories", "featured").
 * Zero database data loss.
 */
export async function toggleSectionDelist(
  sectionId: string,
  delist: boolean
): Promise<{ success: boolean; delistedSections: string[]; message: string }> {
  await requireAdmin();

  const row = await prisma.appSetting.findUnique({
    where: { key: "feed.delisted_sections" },
  });
  let current: string[] = Array.isArray(row?.value) ? (row.value as string[]) : [];

  if (delist) {
    if (!current.includes(sectionId)) {
      current.push(sectionId);
    }
  } else {
    current = current.filter((s) => s !== sectionId && s !== "all");
  }

  await prisma.appSetting.upsert({
    where: { key: "feed.delisted_sections" },
    create: { key: "feed.delisted_sections", value: current },
    update: { value: current },
  });

  invalidateFeedCache();
  invalidateSlotsCache();

  revalidatePath("/");
  revalidatePath("/admin");
  invalidateFoundersCache();
  revalidatePath("/founders");
  revalidatePath("/category");
  revalidatePath("/submit");

  const sectionName = ALL_SECTIONS.find((s) => s.id === sectionId)?.name || sectionId;

  return {
    success: true,
    delistedSections: current,
    message: delist
      ? `Successfully delisted products from "${sectionName}". Feeds updated.`
      : `Successfully restored products to "${sectionName}". Feeds updated.`,
  };
}

/**
 * Delists/hides products from ALL sections at once via section settings.
 */
export async function delistAllSections(): Promise<{
  success: boolean;
  delistedSections: string[];
  message: string;
}> {
  await requireAdmin();

  const allIds = ALL_SECTIONS.map((s) => s.id);

  await prisma.appSetting.upsert({
    where: { key: "feed.delisted_sections" },
    create: { key: "feed.delisted_sections", value: allIds },
    update: { value: allIds },
  });

  invalidateFeedCache();
  invalidateSlotsCache();

  revalidatePath("/");
  revalidatePath("/admin");
  invalidateFoundersCache();
  revalidatePath("/founders");
  revalidatePath("/category");
  revalidatePath("/submit");

  return {
    success: true,
    delistedSections: allIds,
    message: "Successfully delisted products across ALL sections and feeds (Daily, Weekly, Monthly, Yearly, All-Time, Categories, Featured). All database records are safely preserved.",
  };
}

/**
 * Restores products to ALL sections at once.
 */
export async function restoreAllSections(): Promise<{
  success: boolean;
  delistedSections: string[];
  message: string;
}> {
  await requireAdmin();

  await prisma.appSetting.upsert({
    where: { key: "feed.delisted_sections" },
    create: { key: "feed.delisted_sections", value: [] },
    update: { value: [] },
  });

  invalidateFeedCache();
  invalidateSlotsCache();

  revalidatePath("/");
  revalidatePath("/admin");
  invalidateFoundersCache();
  revalidatePath("/founders");
  revalidatePath("/category");
  revalidatePath("/submit");

  return {
    success: true,
    delistedSections: [],
    message: "Successfully restored products across ALL sections and feeds.",
  };
}

export type UnsubmittedListing = {
  id: string;
  name: string;
  slug: string;
  votes: number;
  live: boolean;
  owner: string;
  isDemo: boolean;
};

/**
 * Listings nobody submitted: the seed script's demo products, plus any an admin
 * added by hand. `isDemo` marks the ones owned by a seed account.
 */
export async function listUnsubmittedListings(): Promise<UnsubmittedListing[]> {
  await requireAdmin();
  const rows = await prisma.product.findMany({
    where: { fromSubmission: null, status: { in: ["LIVE", "ARCHIVED"] } },
    orderBy: { voteCount: "desc" },
    select: {
      id: true, name: true, slug: true, voteCount: true, status: true,
      owner: { select: { name: true, isSeed: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    votes: p.voteCount,
    live: p.status === "LIVE",
    owner: p.owner.name || "Unnamed",
    isDemo: p.owner.isSeed,
  }));
}

/**
 * Hides or restores exactly the listings the admin ticked. Nothing is deleted,
 * and a listing that came from a real submission is never touched, whatever ids
 * are sent.
 */
export async function setUnsubmittedListingsLive(ids: string[], live: boolean): Promise<{ count: number }> {
  await requireAdmin();
  const { count } = await prisma.product.updateMany({
    where: { id: { in: ids }, fromSubmission: null, status: live ? "ARCHIVED" : "LIVE" },
    data: { status: live ? "LIVE" : "ARCHIVED" },
  });

  refreshPublicPages();
  return { count };
}

function refreshPublicPages() {
  invalidateFeedCache();
  invalidateSlotsCache();
  invalidateFoundersCache();
  for (const path of ["/", "/admin", "/founders", "/category", "/submit"]) revalidatePath(path);
  revalidatePath("/founder/[slug]", "page");
  revalidatePath("/product/[slug]", "page");
}

export type DemoAccount = {
  id: string;
  name: string;
  username: string;
  live: boolean;
  submissions: number;
  comments: number;
};

/** Maker accounts created by the seed script, not by a person signing up. */
export async function listDemoAccounts(): Promise<DemoAccount[]> {
  await requireAdmin();
  const rows = await prisma.user.findMany({
    where: { isSeed: true },
    orderBy: { username: "asc" },
    select: {
      id: true, name: true, username: true, isProfilePublic: true,
      _count: { select: { submissions: true, comments: { where: { isDeleted: false } } } },
    },
  });
  return rows.map((u) => ({
    id: u.id,
    name: u.name || u.username,
    username: u.username,
    live: u.isProfilePublic,
    submissions: u._count.submissions,
    comments: u._count.comments,
  }));
}

/** Hides or restores the ticked demo accounts: founder page, search and comments.
 *  Only seed accounts can be changed here, whatever ids are sent. */
export async function setDemoAccountsLive(ids: string[], live: boolean): Promise<{ count: number }> {
  await requireAdmin();
  const { count } = await prisma.user.updateMany({
    where: { id: { in: ids }, isSeed: true, isProfilePublic: !live },
    data: { isProfilePublic: live },
  });
  refreshPublicPages();
  return { count };
}
