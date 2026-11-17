/**
 * Launches whose Launch Feed page Google's AI Overview used as a source.
 *
 * Every entry is a real observation: we searched Google (US, English) for the
 * product and saw our /product/<slug> page cited inside the AI Overview. The
 * screenshot in public/ai-citations/<slug>.jpg is that search, unedited.
 * Only add an entry with a screenshot to back it. AI Overviews change between
 * searches, so `checkedOn` says when it was seen.
 */

export type AiCitation = {
  slug: string;
  name: string;
  tagline: string;
  /** What we typed into Google. */
  query: string;
  /** How the AI Overview used our page. */
  citedAs: "source" | "image";
  /** One line on what the screenshot shows. */
  detail: string;
  checkedOn: string; // ISO date
  image: string;
  /** Vertical focus (percent) of the citation inside the screenshot. */
  focusY: number;
};

export const AI_CITATIONS: AiCitation[] = [
  {
    slug: "nullgrid",
    name: "nullgrid",
    tagline: "Live crypto prices, chat and non-custodial swaps in one clean grid.",
    query: "nullgrid crypto",
    citedAs: "source",
    detail: "Our product page is the first source listed under the AI Overview.",
    checkedOn: "2026-11-17",
    image: "/ai-citations/nullgrid.jpg",
    focusY: 62,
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
    focusY: 20,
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
    focusY: 52,
  },
];

export const googleSearchUrl = (q: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(q)}`;
