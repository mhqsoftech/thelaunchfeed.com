import type { Metadata } from "next";
import Link from "next/link";
import MainLayoutShell from "@/app/MainLayoutShell";
import { Card, Crumbs, FaqSection, H2, LaunchCta } from "@/components/seo/LandingParts";
import { prisma } from "@/lib/db";
import { AI_CITATIONS, googleSearchUrl, type AiCitation } from "@/lib/ai-citations";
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
    a: "Yes. Each card is an unedited screenshot of a Google search we ran in the US, in English, on the date shown. The AI Overview used the product's Launch Feed page as a source or showed an image from it.",
  },
  {
    q: "Will my launch be cited by Google's AI too?",
    a: "Nobody can promise that. AI Overviews change from search to search, and Google picks its sources. What we can do is give every launch a fast, crawlable page with structured data, a clear description and an entry in our llms.txt file, which is what these pages had in common.",
  },
  { ...FAQ_AI_SEARCH, link: undefined },
  FAQ_IS_FREE,
];

const SparkIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
    <path d="M12 2c.4 3.9 1.6 6.5 3.4 8.1C17 11.7 19.4 12.6 22 13c-2.6.4-5 1.3-6.6 2.9C13.6 17.5 12.4 20.1 12 24c-.4-3.9-1.6-6.5-3.4-8.1C7 14.3 4.6 13.4 2 13c2.6-.4 5-1.3 6.6-2.9C10.4 8.5 11.6 5.9 12 2z" />
  </svg>
);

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

function CitationCard({ c, logo }: { c: AiCitation; logo?: string | null }) {
  return (
    <li className="group flex flex-col overflow-hidden rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card">
      <a
        href={c.image}
        target="_blank"
        rel="noopener"
        className="relative block aspect-[4/3] overflow-hidden border-b border-hairline bg-white"
        aria-label={`Open the full Google screenshot for ${c.name}`}
      >
        <img
          src={c.image}
          alt={`Google search for "${c.query}" with an AI Overview citing The Launch Feed's ${c.name} page`}
          width={800}
          height={886}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          style={{ objectPosition: `50% ${c.focusY}%` }}
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-ink/90 px-2.5 py-1 text-xs font-semibold text-void">
          <SparkIcon className="h-3 w-3 text-signal" />
          {c.citedAs === "image" ? "Lead image in AI Overview" : "Source in AI Overview"}
        </span>
      </a>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-hairline bg-surface font-display font-black text-signal">
            {logo ? <img src={logo} alt="" width={40} height={40} loading="lazy" className="h-full w-full object-cover" /> : c.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold text-ink">
              <Link href={`/product/${c.slug}`} className="hover:text-signal">
                {c.name}
              </Link>
            </h3>
            <p className="truncate text-sm text-ink-dim">{c.tagline}</p>
          </div>
        </div>
        <dl className="mt-4 space-y-2 text-sm">
          <div>
            <dt className="text-xs text-ink-faint">Searched on Google</dt>
            <dd className="mt-0.5 font-mono text-ink">&ldquo;{c.query}&rdquo;</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-faint">What the AI Overview did</dt>
            <dd className="mt-0.5 text-ink-dim">{c.detail}</dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5 text-sm">
          <Link href={`/product/${c.slug}`} className="font-semibold text-signal hover:underline">
            View the launch page
          </Link>
          <a href={googleSearchUrl(c.query)} target="_blank" rel="nofollow noopener" className="text-ink-dim hover:text-ink">
            Run the search yourself
          </a>
          <span className="ml-auto text-xs text-ink-faint">
            Seen <time dateTime={c.checkedOn}>{fmtDate(c.checkedOn)}</time>
          </span>
        </div>
      </div>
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
      <div className="max-w-5xl mx-auto py-6 sm:py-10 px-4 sm:px-6 space-y-6 text-ink">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Cited by AI" }]} />

        <section
          aria-labelledby="page-title"
          className="relative overflow-hidden rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card p-6 sm:p-10"
        >
          <div className="tlf-signal-grid absolute inset-0 pointer-events-none" aria-hidden />
          <div className="relative max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-signal/30 bg-signal/10 px-3 py-1 text-xs font-semibold text-signal">
              <SparkIcon className="h-3.5 w-3.5" />
              Real Google searches
            </p>
            <h1 id="page-title" className="mt-4 font-display font-black uppercase tracking-wide text-[30px] sm:text-[44px] leading-[1.02]">
              Launched here. Cited by Google&apos;s AI.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-dim">
              When people search for these products, Google&apos;s AI Overview uses their Launch Feed page as a source.
              Every card below is an unedited screenshot of a search we ran. AI answers change from search to search,
              so each one shows the day it was seen.
            </p>
            <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <p className="font-display font-black text-5xl leading-none text-signal">{AI_CITATIONS.length}</p>
                <p className="mt-1 text-xs text-ink-faint">launches cited in AI Overviews</p>
              </div>
              <div>
                <p className="font-display font-black text-5xl leading-none text-ink">{latest ? fmtDate(latest).split(",")[0] : ""}</p>
                <p className="mt-1 text-xs text-ink-faint">last checked</p>
              </div>
            </div>
            <LaunchCta secondary={{ href: "/launch-guide", label: "Read the launch guide" }} />
          </div>
        </section>

        <section aria-labelledby="citations-heading">
          <h2 id="citations-heading" className="sr-only">
            AI Overview citations
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AI_CITATIONS.map((c) => (
              <CitationCard key={c.slug} c={c} logo={logos.get(c.slug)} />
            ))}
          </ul>
        </section>

        <Card labelledBy="why-heading">
          <H2 id="why-heading">Why these pages get picked up</H2>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              { t: "A page about one product", d: "Each launch gets its own permanent page with the name, tagline, description, screenshots and maker, served as plain HTML that crawlers read in one pass." },
              { t: "Structured data", d: "Every product page carries schema.org JSON-LD, so search engines know which product, maker and category the page is about." },
              { t: "A file written for AI", d: "Live launches are listed in our llms.txt and llms-full.txt, plain-text summaries that AI assistants can read and cite." },
            ].map((x) => (
              <li key={x.t} className="rounded-xl border border-hairline p-5">
                <h3 className="font-semibold text-ink">{x.t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-dim">{x.d}</p>
              </li>
            ))}
          </ul>
        </Card>

        <FaqSection faqs={FAQS} />
      </div>
    </MainLayoutShell>
  );
}
