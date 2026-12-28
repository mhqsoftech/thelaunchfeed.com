/**
 * Launches whose Launch Feed page Google's AI Overview used as a source.
 *
 * Every entry is a real observation: a Google search in English for the product
 * where our /product/<slug> page was cited by the AI answer. The screenshot in
 * public/ai-citations/<slug>.jpg is that search, unedited.
 * Only add an entry with a screenshot to back it. AI Overviews change between
 * searches, so `checkedOn` says when it was seen.
 */

export type Area = { x: number; y: number; w: number; h: number };

export type AiCitation = {
  slug: string;
  name: string;
  tagline: string;
  /** What was typed into Google. Leave it out when the screenshot doesn't show it. */
  query?: string;
  /** How the AI Overview used our page. */
  citedAs: "source" | "image";
  /** One line on what the screenshot shows. */
  detail: string;
  checkedOn: string; // ISO date
  image: string;
  /** Screenshot size in pixels. */
  size: { w: number; h: number };
  /** The part of the screenshot the page shows, in its pixels. */
  crop: Area;
  /** A closer part for phones, where a wide screenshot is too small to read. */
  phoneCrop?: Area;
  /** Where The Launch Feed appears, in its pixels. The page draws an outline there. */
  mark: Area;
};

/** Newest first. */
export const AI_CITATIONS: AiCitation[] = [
  {
    slug: "inboxsure",
    name: "InboxSure",
    tagline: "Verify email addresses one at a time or in bulk, with catch-all, disposable and role detection.",
    query: "inbox sure",
    citedAs: "source",
    detail: "Our product page is the first source listed beside the AI Overview.",
    checkedOn: "2026-12-29",
    image: "/ai-citations/inboxsure.jpg",
    size: { w: 2000, h: 1109 },
    crop: { x: 0, y: 0, w: 2000, h: 1109 },
    phoneCrop: { x: 1385, y: 300, w: 590, h: 480 },
    mark: { x: 1424, y: 350, w: 506, h: 188 },
  },
  {
    slug: "dfy-inbox-setup",
    name: "DFY Inbox Setup",
    tagline: "Order Google Workspace, Microsoft 365 and Azure inboxes for cold email.",
    citedAs: "source",
    detail: "Our product page is the first source shown under the AI answer.",
    checkedOn: "2026-12-29",
    image: "/ai-citations/dfy-inbox-setup.jpg",
    size: { w: 1736, h: 578 },
    crop: { x: 90, y: 0, w: 1400, h: 578 },
    phoneCrop: { x: 100, y: 205, w: 655, h: 370 },
    mark: { x: 133, y: 245, w: 596, h: 290 },
  },
  {
    slug: "nullgrid",
    name: "nullgrid",
    tagline: "Live crypto prices, chat and non-custodial swaps in one clean grid.",
    query: "nullgrid crypto",
    citedAs: "source",
    detail: "Our product page is the first source listed under the AI Overview.",
    checkedOn: "2026-11-17",
    image: "/ai-citations/nullgrid.jpg",
    size: { w: 800, h: 886 },
    crop: { x: 0, y: 185, w: 800, h: 560 },
    mark: { x: 28, y: 394, w: 714, h: 124 },
  },
  {
    slug: "puremail",
    name: "PureMail",
    tagline: "Cold email infrastructure on real Google Workspace and Microsoft 365 inboxes from $2.90.",
    query: "PureMail cold email infrastructure",
    citedAs: "image",
    detail: "The AI Overview opens with the product card from our page as its lead image.",
    checkedOn: "2026-11-17",
    image: "/ai-citations/puremail.jpg",
    size: { w: 800, h: 886 },
    crop: { x: 0, y: 0, w: 800, h: 560 },
    mark: { x: 618, y: 231, w: 152, h: 130 },
  },
  {
    slug: "questwell",
    name: "QuestWell",
    tagline: "Small quests for a calmer you.",
    query: "QuestWell app",
    citedAs: "source",
    detail: "Our product page is listed as a source for the AI Overview's answer.",
    checkedOn: "2026-11-17",
    image: "/ai-citations/questwell.jpg",
    size: { w: 800, h: 886 },
    crop: { x: 0, y: 180, w: 800, h: 560 },
    mark: { x: 28, y: 424, w: 714, h: 124 },
  },
];

export const googleSearchUrl = (q: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(q)}`;
