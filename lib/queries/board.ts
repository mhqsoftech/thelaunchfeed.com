import { format } from "date-fns";
import { prisma } from "@/lib/db";
import { getWeeklyCycleRange, getWeeklyCycleRangeForStart, weekStartKey } from "@/lib/schedule";
import { getFeedProducts } from "@/lib/queries/products";
import { getCategoriesWithCounts } from "@/lib/queries/categories";
import { SITE_URL, WEBSITE_ID, breadcrumb } from "@/lib/seo/schema";
import type { HomeFeedInitialData, FeedTab } from "@/components/home/HomeFeedClient";
import type { LiveTopProductItem } from "@/components/home/HomeEditorialSection";

/** One pill in the home page's week strip. `start` is the IST Monday. */
export type WeekTab = {
  start: string;
  label: string;
  range: string;
  year: number;
  /** ISO week number, e.g. 50. */
  week: number;
  /** Live launches that week. */
  count: number;
  current: boolean;
};

/**
 * Resolve a `?week=YYYY-MM-DD` value (IST Monday) to a past or current
 * weekly cycle. Anything else, including future weeks, means this week.
 */
export function resolveWeek(param: string | null | undefined, now = new Date()) {
  const current = getWeeklyCycleRange(now);
  const picked = param ? getWeeklyCycleRangeForStart(param) : null;
  const range = picked && picked.start <= current.start ? picked : current;
  return { range, start: weekStartKey(range), isCurrent: range.start.getTime() === current.start.getTime() };
}

function weekLabels(start: string, current: string, now: Date) {
  const [y, m, d] = start.split("-").map(Number);
  const from = new Date(y, m - 1, d);
  const to = new Date(y, m - 1, d + 6);
  const sameMonth = from.getMonth() === to.getMonth();
  let range = `${format(from, "MMM d")} – ${format(to, sameMonth ? "d" : "MMM d")}`;
  if (to.getFullYear() !== now.getFullYear()) range += `, ${to.getFullYear()}`;
  const [cy, cm, cd] = current.split("-").map(Number);
  const weeksAgo = Math.round((Date.UTC(cy, cm - 1, cd) - Date.UTC(y, m - 1, d)) / (7 * 864e5));
  const label = weeksAgo === 0 ? "This week" : weeksAgo === 1 ? "Last week" : range;
  return { label, range, year: to.getFullYear() };
}

let weekTabsCache: { at: number; key: string; data: WeekTab[] } | null = null;

/**
 * This week plus every earlier week (up to a year back) that had at least
 * one launch, newest first. Weeks are binned in SQL against a fixed Monday
 * 00:30 UTC origin (6:00 AM IST), so no timezone conversion is involved.
 */
export async function getWeekTabs(now = new Date(), maxWeeks = 52): Promise<WeekTab[]> {
  const current = weekStartKey(getWeeklyCycleRange(now));
  if (weekTabsCache && weekTabsCache.key === current && Date.now() - weekTabsCache.at < 60_000) return weekTabsCache.data;

  const rows = await prisma.$queryRaw<{ wk: Date; n: number }[]>`
    SELECT date_bin('7 days', "launchedAt", TIMESTAMP '2024-01-01 00:30:00') AS wk, COUNT(*)::int AS n
      FROM "Product"
     WHERE "status" = 'LIVE'
     GROUP BY 1
     ORDER BY 1 DESC
     LIMIT ${maxWeeks + 8}`.catch(() => [] as { wk: Date; n: number }[]);

  const counts = new Map<string, number>([[current, 0]]);
  for (const { wk, n } of rows) {
    const r = resolveWeek(weekStartKey(getWeeklyCycleRange(new Date(wk))), now);
    counts.set(r.start, (counts.get(r.start) ?? 0) + Number(n));
  }
  const data = [...counts.keys()]
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, maxWeeks)
    .map((start) => ({
      start,
      current: start === current,
      count: counts.get(start) ?? 0,
      week: Number(getWeeklyCycleRangeForStart(start)?.key.split("-W")[1] ?? 0),
      ...weekLabels(start, current, now),
    }));
  weekTabsCache = { at: Date.now(), key: current, data };
  return data;
}

/** Server-side preload shared by the home page and /leaderboard/[period].
 *  `week` (home page only) picks a past weekly cycle by its IST Monday. */
export async function loadBoard(tab: FeedTab, week?: { start: Date; isCurrent: boolean }) {
  let initialFeed: HomeFeedInitialData | undefined;
  let initialCategories: { id?: string; slug: string; name: string; productCount: number }[] = [];
  let liveTopProducts: LiveTopProductItem[] = [];

  try {
    const [feed, cats, topProducts] = await Promise.all([
      getFeedProducts(
        week && !week.isCurrent ? { tab, page: 1, limit: 50, date: week.start, fallback: false } : { tab, page: 1, limit: 50 }
      ),
      getCategoriesWithCounts().catch(() => []),
      prisma.product
        .findMany({
          where: { status: "LIVE" },
          orderBy: { voteCount: "desc" },
          take: 5,
          select: {
            id: true,
            name: true,
            tagline: true,
            slug: true,
            voteCount: true,
            owner: { select: { username: true, name: true } },
            category: { select: { name: true } },
            revenue: { select: { mrrCents: true, isVerified: true } },
          },
        })
        .catch(() => []),
    ]);

    initialFeed = {
      products: feed.products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        votes: p.voteCount ?? p.votes ?? 0,
        voteCount: p.voteCount ?? p.votes ?? 0,
        maker: p.maker || (p.owner?.username ? `@${p.owner.username}` : "@maker"),
        makerName: p.makerName || p.owner?.name || p.owner?.username || "Maker",
        category: p.category || "Tech",
        logoUrl: p.logoUrl || null,
        launchedAt: p.launchedAt ? new Date(p.launchedAt).toISOString().slice(0, 10) : undefined,
        revenue: p.revenue || "",
        rank: p.rank,
      })),
      totalCount: feed.totalCount,
      totalPages: feed.totalPages,
    };
    initialCategories = cats;
    liveTopProducts = topProducts;
  } catch (err) {
    console.error(`Failed to preload ${tab} board on server:`, err);
  }

  return { initialFeed, initialCategories, liveTopProducts };
}

/** CollectionPage + ItemList (+ breadcrumbs) for a leaderboard URL. */
export function boardJsonLd(opts: {
  path: string;
  name: string;
  description: string;
  products: Array<{ name: string; slug: string; tagline?: string }>;
  trail?: Array<{ name: string; url: string }>;
}) {
  const url = `${SITE_URL}${opts.path === "/" ? "" : opts.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#page`,
        url,
        name: opts.name,
        description: opts.description,
        isPartOf: { "@id": WEBSITE_ID },
        mainEntity: { "@id": `${url}#list` },
        dateModified: new Date().toISOString(),
      },
      {
        "@type": "ItemList",
        "@id": `${url}#list`,
        name: opts.name,
        itemListOrder: "https://schema.org/ItemListOrderDescending",
        numberOfItems: Math.min(opts.products.length, 20),
        itemListElement: opts.products.slice(0, 20).map((p, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: `${SITE_URL}/product/${p.slug}`,
          name: p.name,
        })),
      },
      ...(opts.trail ? [breadcrumb(opts.trail)] : []),
    ],
  };
}
