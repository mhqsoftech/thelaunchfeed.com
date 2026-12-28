/**
 * What a $0, $5 and $10 launch each get, in one place, so the submit page and
 * /pricing always state the same terms. Every line must stay true to the code:
 *   - launch time: getNext6AmIstRelease (free), activatePlacementSlot (paid)
 *   - link: lib/free-launch.ts and the cron.badge-audit job
 *   - newsletter: queueWeeklyNewsletter in lib/newsletter.ts (upvotes only)
 *   - founder page: public once one product is live (lib/queries/founderView.ts)
 *   - placements: PLACEMENT_TIERS in lib/dodopayments.ts
 * "6:00 AM IST" is localised on screen by withLaunchTime(). Client-safe.
 */

import { FREE_LAUNCH_UPVOTES, LAUNCH_TIME_IST, NEWSLETTER_TOP } from "@/lib/seo/facts";

export type LaunchTier = 0 | 5 | 10;

export type LaunchPlan = {
  tier: LaunchTier;
  price: string;
  name: string;
  tag: string;
  link: string;
  before: string;
  perks: string[];
  limits: string[];
};

export const LAUNCH_PLANS: LaunchPlan[] = [
  {
    tier: 0,
    price: "$0",
    name: "Free launch",
    tag: "Community",
    link: "Dofollow only while our badge is on your site",
    before: `Add our badge and upvote ${FREE_LAUNCH_UPVOTES} new launches`,
    perks: [
      "Permanent product page",
      "Free founder page with its own public link",
      "Ranked on the leaderboards by upvotes",
      "Announced on our social channels",
      `In our Monday newsletter if you finish in the week's top ${NEWSLETTER_TOP}`,
      "Winner badges if you finish in the top 3",
    ],
    limits: [
      "Waits for the next daily batch",
      "Remove the badge and your link becomes nofollow",
      "No Featured ticker or Spotlight placement",
    ],
  },
  {
    tier: 5,
    price: "$5",
    name: "Featured",
    tag: "30 days",
    link: "Permanent dofollow, no badge needed",
    before: "Nothing extra, just checkout",
    perks: [
      "Everything in Free, without the badge and upvote steps",
      "30 days in the Featured ticker on every page",
      "Ticker links straight to your website",
    ],
    limits: ["No Spotlight placement"],
  },
  {
    tier: 10,
    price: "$10",
    name: "Premium Spotlight",
    tag: "Best value",
    link: "Permanent dofollow, no badge needed",
    before: "Nothing extra, just checkout",
    perks: [
      "Everything in Featured, including 30 days in the ticker",
      "30 days in the Spotlight rail (sidebar on desktop, top strip on phones)",
      "Shown ahead of free listings in both placements",
    ],
    limits: [],
  },
];

/** Side-by-side terms: [free, $5, $10]. */
export const LAUNCH_TERMS: Array<{ label: string; values: [string, string, string] }> = [
  { label: "Price", values: ["$0", "$5 once", "$10 once"] },
  { label: "Goes live", values: [`Next daily batch, ${LAUNCH_TIME_IST}`, "As soon as payment clears", "As soon as payment clears"] },
  { label: "Badge and upvote steps", values: ["Required", "Not needed", "Not needed"] },
  { label: "Dofollow link to your site", values: ["While our badge is on your site", "Permanent", "Permanent"] },
  { label: "If you remove our badge", values: ["Link becomes nofollow until it's back", "Nothing changes", "Nothing changes"] },
  { label: "Product page", values: ["Permanent", "Permanent", "Permanent"] },
  { label: "Founder page with its own public link", values: ["Yes", "Yes", "Yes"] },
  { label: "Weekly newsletter, by upvotes", values: [`Week's top ${NEWSLETTER_TOP}`, `Week's top ${NEWSLETTER_TOP}`, `Week's top ${NEWSLETTER_TOP}`] },
  { label: "Featured ticker on every page", values: ["No", "30 days", "30 days"] },
  { label: "Spotlight rail", values: ["No", "No", "30 days"] },
  { label: "Ranks on the leaderboards by upvotes", values: ["Yes", "Yes", "Yes"] },
];

/** How a paid launch went out, as reported by the payment check. */
export type PaidLaunchState = "live" | "check" | "batch";
