import HomeFeedClient from "@/components/home/HomeFeedClient";
import { loadBoard, boardJsonLd, getWeekTabs, resolveWeek } from "@/lib/queries/board";

/** The home page. `weekParam` is an IST Monday (`YYYY-MM-DD`); this week without it. */
export default async function HomeBoard({ weekParam }: { weekParam?: string }) {
  // The home page is a weekly board: one flat list ranked by votes. This
  // week by default; `?week=YYYY-MM-DD` (IST Monday) shows an earlier week.
  const week = resolveWeek(weekParam);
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
