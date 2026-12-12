import type { Metadata } from "next";
import { redirect } from "next/navigation";
import HomeFeedClient from "@/components/home/HomeFeedClient";
import { loadBoard, boardJsonLd, getWeekTabs, resolveWeek } from "@/lib/queries/board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/** Legacy `/?tab=` links for the longer boards go to their own pages.
 *  (Not TAB_PATHS: values exported from a client module aren't readable here.) */
const LEGACY_TABS: Record<string, string> = {
  monthly: "/leaderboard/monthly",
  yearly: "/leaderboard/yearly",
  alltime: "/leaderboard/all-time",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; week?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const legacy = params.tab && LEGACY_TABS[params.tab];
  if (legacy) redirect(legacy);

  // The home page is a weekly board: one flat list ranked by votes. This
  // week by default; `?week=YYYY-MM-DD` (IST Monday) shows an earlier week.
  const week = resolveWeek(params.week);
  const [{ initialFeed, initialCategories, liveTopProducts }, weekTabs] = await Promise.all([
    loadBoard("weekly", { start: week.range.start, isCurrent: week.isCurrent }),
    getWeekTabs().catch(() => []),
  ]);

  const jsonLd = boardJsonLd({
    path: "/",
    name: "This week's top software & AI product launches",
    description:
      "This week's new software, SaaS and AI products, ranked by community upvotes on The Launch Feed.",
    products: initialFeed?.products ?? [],
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <HomeFeedClient
        variant="home"
        initialFeed={initialFeed}
        initialTab="weekly"
        weekTabs={weekTabs}
        initialWeek={week.start}
        initialCategories={initialCategories}
        liveTopProducts={liveTopProducts}
      />
    </>
  );
}
