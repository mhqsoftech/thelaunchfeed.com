import { prisma } from "@/lib/db";
import { getVisitorStats } from "@/lib/outbound/stats";
import { getProductBySlug } from "@/lib/queries/products";
import { getWeeklyCycleRange, getWeeklyCycleRangeForStart, weekStartKey } from "@/lib/schedule";

/**
 * What a launch achieved in its week. A rank appears only once the week has
 * closed and only from the stored result, never from today's vote counts.
 */
export async function getLaunchResults(slug: string) {
  const product = await getProductBySlug(slug);
  if (!product) return null;
  const week = getWeeklyCycleRange(product.launchedAt);
  const closed = week.end <= new Date();
  // Read fresh: getProductBySlug may be a minute old, and this hides private numbers.
  const own = await prisma.product.findUnique({ where: { id: product.id }, select: { details: true } });
  const shareVisitors = (own?.details as { shareVisitors?: unknown } | null)?.shareVisitors === true;

  const [snapshot, launches, stats] = await Promise.all([
    closed
      ? prisma.rankSnapshot.findUnique({
          where: { productId_period_periodKey: { productId: product.id, period: "WEEKLY", periodKey: week.key } },
          select: { rank: true, voteCount: true },
        })
      : null,
    prisma.product.count({ where: { status: "LIVE", owner: { isSeed: false }, launchedAt: { gte: week.start, lt: week.end } } }),
    shareVisitors ? getVisitorStats([product.id]) : null,
  ]);

  const day = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const weekLabel = `the week of ${day(week.start)}, ${week.start.getUTCFullYear()}`;
  const rank = snapshot?.rank ?? null;
  const headline = rank
    ? `#${rank} of the week`
    : closed
      ? "Launched on The Launch Feed"
      : "Live on this week's board";
  return {
    product,
    closed,
    closesAt: week.end,
    weekHref: getWeeklyCycleRangeForStart(weekStartKey(week)) ? `/?week=${weekStartKey(week)}` : "/leaderboard/weekly",
    weekLabel,
    rank,
    votes: snapshot?.voteCount ?? product.voteCount,
    launches,
    shareVisitors,
    visitors: stats?.[product.id]?.last30 ?? null,
    headline,
    shareText: rank
      ? `${product.name} finished #${rank} in ${weekLabel} on The Launch Feed.`
      : closed
        ? `${product.name} launched on The Launch Feed.`
        : `${product.name} is live on this week's Launch Feed board.`,
  };
}
