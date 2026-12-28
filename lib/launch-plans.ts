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

/** Where the plans differ, side by side: [free, $5, $10]. */
export const LAUNCH_TERMS: Array<{ label: string; values: [string, string, string] }> = [
  { label: "Goes live", values: [`Next daily batch, ${LAUNCH_TIME_IST}`, "Instantly, once payment clears", "Instantly, once payment clears"] },
  { label: "Before you launch", values: [`Add our badge and upvote ${FREE_LAUNCH_UPVOTES} new launches`, "Nothing, just checkout", "Nothing, just checkout"] },
  { label: "Review", values: ["In the queue, before the batch", "Only if the wording is flagged", "Only if the wording is flagged"] },
  { label: "Dofollow link to your site", values: ["While our badge is on your site", "Permanent", "Permanent"] },
  { label: "If you remove our badge", values: ["Link is nofollow until it's back", "Nothing changes", "Nothing changes"] },
  { label: "Featured ticker on every page", values: ["No", "30 days", "30 days"] },
  { label: "Spotlight (sidebar, or top strip on phones)", values: ["No", "No", "30 days"] },
];

/** What every launch gets, whatever it costs. */
export const EVERY_LAUNCH: Array<{ title: string; detail: string }> = [
  { title: "Permanent product page", detail: "It stays up after your launch week, with a link to your site." },
  { title: "Free founder page", detail: "Lists your launches at its own public link, ready to share." },
  { title: "Leaderboard ranking", detail: "Ranked by upvotes only. Paying never moves you up." },
  { title: "Weekly newsletter", detail: `The week's top ${NEWSLETTER_TOP} by upvotes go in our Monday email, linked to their pages.` },
  { title: "Launch announcement", detail: "Posted on our social channels when you go live." },
  { title: "Winner badges", detail: "Finish in the top 3 of a week or month to earn one." },
];

/** How a paid launch went out, as reported by the payment check. */
export type PaidLaunchState = "live" | "check" | "batch";
