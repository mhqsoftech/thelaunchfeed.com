import { getPublicProfile, getSuggestedFounders } from "@/lib/queries/user";
import { getAccoladeDetails } from "@/lib/awards";
import { computeAwardsForProducts } from "@/lib/queries/awards";
import { getFounderScore } from "@/lib/founder-score";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

function history(input: Prisma.JsonValue) {
  if (!Array.isArray(input)) return undefined;
  return input.flatMap(row => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return [];
    const { period, amountCents } = row;
    return typeof period === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(period) && typeof amountCents === "number"
      ? [{ period, amountCents }] : [];
  });
}

function monthly(cents: number) {
  return cents >= 100000 ? `$${(cents / 100000).toFixed(1)}K / mo`
    : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)} / mo`;
}

async function publicRevenue(userId: string, productIds: string[]) {
  const connections = await prisma.revenueConnection.findMany({
    where: {
      userId, status: "ACTIVE", user: { isProfilePublic: true, showRevenuePublic: true },
      // Don't expose a provider total that would undo a product's display preference.
      revenues: { none: { OR: [
        { displayMode: { not: "EXACT" } }, { productId: { notIn: productIds } }, { isVerified: false },
      ] } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      provider: true, mrrCents: true, totalRevenueCents: true, monthlyHistoryJson: true, dailyHistoryJson: true,
      revenues: {
        where: { productId: { in: productIds }, isVerified: true },
        select: { productId: true, mrrCents: true, totalRevenueCents: true },
      },
    },
  });
  const byProduct = new Map(connections.flatMap(c => c.revenues).map(r => [r.productId, monthly(r.mrrCents)]));
  const providers = connections.map(c => ({
    providerName: c.provider[0] + c.provider.slice(1).toLowerCase(),
    mrrCents: c.mrrCents || c.revenues.reduce((sum, r) => sum + r.mrrCents, 0),
    totalRevenueCents: c.totalRevenueCents || c.revenues.reduce((sum, r) => sum + r.totalRevenueCents, 0),
    monthlyHistory: history(c.monthlyHistoryJson),
    dailyHistory: history(c.dailyHistoryJson),
  })).filter(p => p.mrrCents > 0);
  const mrrCents = providers.reduce((sum, p) => sum + p.mrrCents, 0);
  return {
    byProduct,
    chart: mrrCents ? {
      revenueFormatted: monthly(mrrCents), mrrCents, providerName: providers[0].providerName, series: providers,
      totalRevenueCents: providers.reduce((sum, p) => sum + p.totalRevenueCents, 0),
    } : null,
  };
}

// The public page and owner preview share this explicit browser-safe shape.
export async function buildFounderView(username: string, viewerId?: string) {
  const f = await getPublicProfile(username, viewerId);
  if (!f) return null;
  const [awards, revenue] = await Promise.all([
    computeAwardsForProducts(f.products),
    f.showRevenuePublic ? publicRevenue(f.id, f.products.map(p => p.id)) : null,
  ]);
  const totalVotes = f.products.reduce((sum, p) => sum + p.voteCount, 0);
  const joinedAt = f.createdAt.toISOString().slice(0, 10);
  const score = getFounderScore(f.products.length, totalVotes, joinedAt, f._count.votes);
  return {
    username: f.username, name: f.name.trim() || f.username, handle: `@${f.username}`,
    bio: f.bio?.trim() || "", title: f.title?.trim() || "", image: f.image,
    website: f.websiteUrl || "", twitter: f.twitterHandle || "", github: f.githubHandle || "",
    chart: revenue?.chart ?? null, totalVotes, joinedAt, points: score.points,
    products: f.products.map(p => ({
      slug: p.slug, name: p.name, tagline: p.tagline, logoUrl: p.logoUrl,
      category: p.category, commentCount: p.commentCount, votes: p.voteCount,
      revenue: revenue?.byProduct.get(p.id),
      launchedAt: p.launchedAt.toISOString().slice(0, 10),
      awards: getAccoladeDetails(awards.get(p.id) || [], p.slug)
        .filter(a => a.id !== "launch" && (a.id !== "revenue" || revenue?.byProduct.has(p.id)))
        .map(a => a.title),
    })),
  };
}

export type ViewFounder = NonNullable<Awaited<ReturnType<typeof buildFounderView>>>;

export async function buildFounderViewWithSuggested(username: string, suggestedLimit = 6, viewerId?: string) {
  const view = await buildFounderView(username, viewerId);
  if (!view) return null;
  return { view, suggestedFounders: await getSuggestedFounders(view.username, suggestedLimit) };
}
