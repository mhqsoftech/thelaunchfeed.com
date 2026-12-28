import type { Metadata } from "next";
import Link from "@/components/ui/SiteLink";
import MainLayoutShell from "@/app/MainLayoutShell";
import { Crumbs } from "@/components/seo/LandingParts";
import { WideFaq } from "@/components/seo/WideFaq";
import { prisma } from "@/lib/db";
import { AI_CITATIONS, googleSearchUrl, type AiCitation, type Area } from "@/lib/ai-citations";
import { SITE_URL, breadcrumb, webPageNode } from "@/lib/seo/schema";
import { FAQ_AI_SEARCH, FAQ_IS_FREE, faqPageNode, type Faq } from "@/lib/seo/facts";

export const revalidate = 3600;

const PATH = "/cited-by-ai";
const PAGE_URL = `${SITE_URL}${PATH}`;
const TITLE = "Launches Cited by Google's AI Overviews | The Launch Feed";
const DESCRIPTION =
  "Real Google searches where the AI Overview used a product's Launch Feed page as its source. See the screenshots, then launch your own product free.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PAGE_URL, type: "website", siteName: "The Launch Feed" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, creator: "@thelaunchfeed" },
};

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

const FAQS: Faq[] = [
  {
    q: "Are these real Google results?",
    a: "Yes. Each one is a screenshot of a Google search made in English, seen on the date shown. The orange outline is the only thing we add, to show where The Launch Feed appears. Google's AI answer used the product's Launch Feed page as a source or showed an image from it.",
  },
  {
    q: "Will my launch be cited by Google's AI too?",
    a: "Nobody can promise that. AI Overviews change from search to search, and Google picks its sources. What we can do is give every launch a fast, crawlable page with structured data, a clear description and an entry in our llms.txt file, which is what these pages had in common.",
  },
  { ...FAQ_AI_SEARCH, link: undefined },
  FAQ_IS_FREE,
];

const PANEL = "rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card";
const HEADING = "text-2xl sm:text-[32px] font-semibold tracking-tight leading-tight text-ink";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";
const SOLID = `inline-flex items-center justify-center rounded-full bg-signal text-white font-semibold hover:brightness-110 ${FOCUS}`;
const OUTLINE = `inline-flex items-center justify-center rounded-full border border-hairline bg-card text-ink font-semibold hover:bg-surface ${FOCUS}`;

const REASONS = [
  { t: "A page about one product", d: "Each launch gets its own permanent page with the name, tagline, description, screenshots and maker, served as plain HTML that crawlers read in one pass." },
  { t: "Structured data", d: "Every product page carries schema.org JSON-LD, so search engines know which product, maker and category the page is about." },
  { t: "A file written for AI", d: "Live launches are listed in our llms.txt and llms-full.txt, plain-text summaries that AI assistants can read and cite." },
];

async function loadLogos(slugs: string[]) {
  try {
    const rows = await prisma.product.findMany({
      where: { slug: { in: slugs }, status: "LIVE" },
      select: { slug: true, logoUrl: true },
    });
    return new Map(rows.map((r) => [r.slug, r.logoUrl]));
  } catch {
    return new Map<string, string | null>();
  }
}

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** One part of a screenshot, with an outline where The Launch Feed appears. */
function Shot({ c, area, first, className = "" }: { c: AiCitation; area: Area; first: boolean; className?: string }) {
  const { size, mark } = c;
  return (
    <span className={`relative overflow-hidden ${className}`} style={{ aspectRatio: `${area.w} / ${area.h}` }}>
      <span
        className="absolute block"
        style={{ width: pct(size.w, area.w), left: pct(-area.x, area.w), top: pct(-area.y, area.h) }}
      >
        <img
          src={c.image}
          alt={`Google's AI answer ${c.query ? `for "${c.query}"` : `about ${c.name}`}, citing The Launch Feed's ${c.name} page`}
          width={size.w}
          height={size.h}
          loading={first ? "eager" : "lazy"}
          className="block h-auto w-full max-w-none"
        />
        <span
          aria-hidden
          className="absolute rounded-lg border-2 border-signal sm:rounded-xl sm:border-[3px]"
          style={{ left: pct(mark.x, size.w), top: pct(mark.y, size.h), width: pct(mark.w, size.w), height: pct(mark.h, size.h) }}
        />
      </span>
    </span>
  );
}

function Citation({ c, logo, first }: { c: AiCitation; logo?: string | null; first: boolean }) {
  return (
    <li id={c.slug} className={`scroll-mt-24 grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] ${PANEL}`}>
      <div className="flex flex-col p-6 sm:p-8 lg:p-10">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-hairline bg-surface text-lg font-semibold text-signal">
            {logo ? <img src={logo} alt="" width={48} height={48} loading="lazy" className="h-full w-full object-cover" /> : c.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight">{c.name}</h3>
            <p className="mt-1 text-sm leading-snug text-ink-dim">{c.tagline}</p>
          </div>
        </div>
        <p className="mt-8 text-sm text-ink-dim">{c.query ? "Searched on Google" : "Google's AI answer about"}</p>
        <p className="mt-1.5 text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]">
          {c.query ? <>&ldquo;{c.query}&rdquo;</> : c.name}
        </p>
        <p className="mt-5 max-w-xl leading-relaxed text-ink-dim">{c.detail}</p>
        <p className="mt-3 mb-8 text-sm text-ink-dim">
          Seen on <time dateTime={c.checkedOn}>{fmtDate(c.checkedOn)}</time>
        </p>
        <div className="mt-auto flex flex-wrap gap-3">
          <Link href={`/product/${c.slug}`} aria-label={`View ${c.name}'s launch page`} className={`h-11 px-5 text-[15px] ${OUTLINE}`}>
            View launch page
          </Link>
          {c.query && (
            <a
              href={googleSearchUrl(c.query)}
              target="_blank"
              rel="nofollow noopener"
              aria-label={`Search Google for ${c.query}`}
              className={`inline-flex h-11 items-center px-2 text-[15px] font-medium text-ink-dim hover:text-ink hover:underline ${FOCUS}`}
            >
              Run this search
            </a>
          )}
        </div>
      </div>
      <a
        href={c.image}
        target="_blank"
        rel="noopener"
        aria-label={`Open the full Google screenshot for ${c.name}`}
        className="group relative flex flex-col justify-center self-stretch border-t border-hairline bg-white lg:border-l lg:border-t-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-signal"
      >
        <Shot c={c} area={c.crop} first={first} className={c.phoneCrop ? "hidden sm:block" : "block"} />
        {c.phoneCrop && <Shot c={c} area={c.phoneCrop} first={false} className="block sm:hidden" />}
        <span className="block border-t border-black/10 bg-white py-3 text-center text-sm font-medium text-black group-hover:bg-neutral-100 sm:absolute sm:bottom-3 sm:right-3 sm:rounded-full sm:border sm:px-3 sm:py-1.5">
          Open full screenshot
        </span>
      </a>
    </li>
  );
}

export default async function CitedByAiPage() {
  const logos = await loadLogos(AI_CITATIONS.map((c) => c.slug));
  const latest = AI_CITATIONS.map((c) => c.checkedOn).sort().at(-1) ?? "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...webPageNode({ path: PATH, name: "Launches cited by Google's AI Overviews", description: DESCRIPTION, type: "CollectionPage" }),
        dateModified: latest,
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: AI_CITATIONS.length,
          itemListElement: AI_CITATIONS.map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name,
            url: `${SITE_URL}/product/${c.slug}`,
          })),
        },
      },
      { ...breadcrumb([{ name: "Home", url: SITE_URL }, { name: "Cited by AI", url: PAGE_URL }]), "@id": `${PAGE_URL}#breadcrumb` },
      faqPageNode(PAGE_URL, FAQS),
    ],
  };

  return (
    <MainLayoutShell rails={false}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="pb-6 text-ink space-y-16 sm:space-y-24">
        <header className="space-y-8 sm:space-y-10">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Cited by AI" }]} />
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16 lg:items-end">
            <div>
              <h1 className="font-display font-black uppercase tracking-wide text-[34px] sm:text-[52px] xl:text-[68px] leading-none">
                Launched here. <span className="sm:block text-balance">Cited by Google&apos;s AI.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-ink-dim">
                In real searches for these products, Google&apos;s AI used their Launch Feed page as a source or showed an image from it.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/submit" className={`h-12 px-6 text-[15px] ${SOLID}`}>Launch your product free</Link>
                <Link href="/launch-guide" className={`h-12 px-6 text-[15px] ${OUTLINE}`}>Read the launch guide</Link>
              </div>
            </div>
            <nav aria-label="Searches on this page">
              <ul className="border-t border-hairline">
                {AI_CITATIONS.map((c) => (
                  <li key={c.slug} className="border-b border-hairline">
                    <a href={`#${c.slug}`} className={`group flex items-baseline justify-between gap-4 py-4 ${FOCUS}`}>
                      <span className="font-medium group-hover:text-signal transition-colors">{c.name}</span>
                      <span className="text-right text-ink-dim">{c.citedAs === "image" ? "Lead image" : "Listed source"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>

        <section aria-labelledby="citations-heading">
          <h2 id="citations-heading" className={HEADING}>What Google showed</h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-ink-dim">
            These are screenshots of real searches. The orange outline is ours and marks where The Launch Feed appears.
            AI answers change, so a page cited one day may not be cited the next.
          </p>
          <ul className="mt-8 space-y-5 sm:space-y-6">
            {AI_CITATIONS.map((c, i) => (
              <Citation key={c.slug} c={c} logo={logos.get(c.slug)} first={i === 0} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="why-heading">
          <h2 id="why-heading" className={HEADING}>What every launch page gives AI search</h2>
          <ul className={`mt-8 grid md:grid-cols-3 ${PANEL}`}>
            {REASONS.map((x, i) => (
              <li key={x.t} className={`p-6 sm:p-8 lg:p-10 border-hairline ${i > 0 ? "border-t md:border-l md:border-t-0" : ""}`}>
                <h3 className="text-lg font-semibold">{x.t}</h3>
                <p className="mt-3 leading-relaxed text-ink-dim">{x.d}</p>
              </li>
            ))}
          </ul>
        </section>

        <WideFaq faqs={FAQS} heading="Questions about AI citations" />
      </div>
    </MainLayoutShell>
  );
}
