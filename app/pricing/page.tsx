import { ordersPaused } from "@/lib/directory-orders/settings";
import type { Metadata } from "next";
import Link from "@/components/ui/SiteLink";
import MainLayoutShell from "@/app/MainLayoutShell";
import { withLaunchTime } from "@/components/ui/withLaunchTime";
import { NextReleaseDate } from "@/components/ui/LaunchTime";
import { Crumbs } from "@/components/seo/LandingParts";
import { ORG_ID, SITE_URL, breadcrumb, webPageNode } from "@/lib/seo/schema";
import {
  CONTENT_UPDATED_ISO,
  FAQ_BACKLINK,
  FAQ_IS_FREE,
  LAUNCH_TIME_IST,
  faqPageNode,
  type Faq,
} from "@/lib/seo/facts";
import { EVERY_LAUNCH, LAUNCH_TERMS } from "@/lib/launch-plans";
import { RAIL_DAYS_PER_BLOCK, RAIL_PRICE_PER_BLOCK_CENTS } from "@/lib/rail-spotlight-shared";
import { connection } from "next/server";
import { isAdminUser } from "@/lib/auth";
import { directoryCheckout, directoryMode } from "@/lib/directory-orders/payment";
import { directoryAccess } from "@/lib/directory-orders/access";
import { packages, orderFormPath, pausedMessage } from "@/lib/directory-orders/shared";

const PATH = "/pricing";
const PAGE_URL = `${SITE_URL}${PATH}`;
const RAIL_PRICE = `$${RAIL_PRICE_PER_BLOCK_CENTS / 100}`;
const TITLE = "Launch & Directory Submission Pricing | The Launch Feed";
const DESCRIPTION = `Launch free or get featured from $5. Order 50 manual directory submissions for $49 or 110 for $99, with progress updates and screenshot proof.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PAGE_URL, type: "website", siteName: "The Launch Feed" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, creator: "@thelaunchfeed" },
};

const PLANS = [
  { id: "free", name: "Free launch", price: "$0", terms: "No card needed", href: "/submit?plan=0", cta: "Launch free" },
  { id: "featured", name: "Featured", price: "$5", terms: "Paid once", href: "/submit?plan=5", cta: "Launch for $5" },
  { id: "premium", name: "Premium Spotlight", price: "$10", terms: "Paid once", href: "/submit?plan=10", cta: "Launch for $10" },
];
/** The column drawn as the recommended plan. */
const BEST = 2;

const PRICE_LIST = [
  { href: "#directories", name: "Manual directory submissions", price: packages.map((p) => `$${p.price}`).join(" or ") },
  { href: "#launch", name: "Launch on The Launch Feed", price: "$0, $5 or $10" },
  { href: "#spotlight", name: "Sidebar Spotlight", price: `${RAIL_PRICE} for ${RAIL_DAYS_PER_BLOCK} days` },
];

const DIRECTORY_INCLUDES = [
  "One product, submitted by hand",
  "Directories matched to your product",
  "No directory fees or required footer badges",
  "Live status and screenshot proof for each submission",
];

const PANEL = "rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card";
const HEADING = "text-2xl sm:text-[32px] font-semibold tracking-tight leading-tight text-ink";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";
const SOLID = `inline-flex items-center justify-center rounded-full bg-signal text-white font-semibold hover:brightness-110 ${FOCUS}`;
const OUTLINE = `inline-flex items-center justify-center rounded-full border border-hairline bg-card text-ink font-semibold hover:bg-surface ${FOCUS}`;
const TERMS_GRID = "grid grid-cols-[minmax(11rem,0.9fr)_repeat(3,minmax(0,1fr))]";

function Check() {
  return (
    <svg viewBox="0 0 20 20" className="mt-1 h-4 w-4 shrink-0 text-signal" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const FAQS: Faq[] = [
  {
    q: "Are paid launches a subscription?",
    a: `No. Featured ($5) and Premium Spotlight ($10) are one-time payments that cover 30 days. The sidebar Spotlight is ${RAIL_PRICE} per product for each ${RAIL_DAYS_PER_BLOCK}-day block you book.`,
  },
  {
    q: "Do paid launches rank higher on the leaderboard?",
    a: "No. The boards are ranked by community upvotes only. Paying buys extra placements, the Featured ticker and the Spotlight rail, plus a faster start without the badge and upvote steps.",
  },
  {
    q: "Can I promote a product that is already live?",
    a: "Yes. Open your dashboard and choose Featured or Premium Spotlight for any of your live products. Either one also makes its dofollow link permanent, with no badge needed. You can also book the sidebar Spotlight for as many 3-day blocks as you like.",
    link: { href: "/profile?tab=subscriptions", label: "Open your dashboard" },
  },
  {
    q: "Is every launch reviewed?",
    a: `Free launches are reviewed in the queue and go live with the next daily batch at ${LAUNCH_TIME_IST}. Paid launches go live as soon as payment clears, unless the listing mentions things like fake engagement or market manipulation. Those are held until we've checked them.`,
  },
  FAQ_IS_FREE,
  FAQ_BACKLINK,
];

export default async function PricingPage() {
  await connection();
  const [{ user }, paused] = await Promise.all([directoryAccess(), ordersPaused()]);
  const admin = !!user && isAdminUser(user);
  const test = directoryMode() === "test_mode";
  const available = admin || !!(directoryCheckout(50) && directoryCheckout(110));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { ...webPageNode({ path: PATH, name: "Pricing", description: DESCRIPTION }), dateModified: CONTENT_UPDATED_ISO },
      {
        "@type": "Service",
        "@id": `${PAGE_URL}#service`,
        name: "Product launch and featured placement",
        serviceType: "Product launch listing",
        provider: { "@id": ORG_ID },
        url: PAGE_URL,
        offers: [
          { "@type": "Offer", name: "Free launch", price: "0", priceCurrency: "USD", url: `${SITE_URL}/submit` },
          { "@type": "Offer", name: "Featured, 30 days", price: "5", priceCurrency: "USD", url: `${SITE_URL}/submit` },
          { "@type": "Offer", name: "Premium Spotlight, 30 days", price: "10", priceCurrency: "USD", url: `${SITE_URL}/submit` },
          {
            "@type": "Offer",
            name: `Sidebar Spotlight, ${RAIL_DAYS_PER_BLOCK} days`,
            price: String(RAIL_PRICE_PER_BLOCK_CENTS / 100),
            priceCurrency: "USD",
            url: `${SITE_URL}/spotlight/book`,
          },
        ],
      },
      { ...breadcrumb([{ name: "Home", url: SITE_URL }, { name: "Pricing", url: PAGE_URL }]), "@id": `${PAGE_URL}#breadcrumb` },
      faqPageNode(PAGE_URL, FAQS),
    ],
  };

  return (
    <MainLayoutShell rails={false}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="pb-6 text-ink space-y-16 sm:space-y-24">
        <header className="space-y-8 sm:space-y-10">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Pricing" }]} />
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16 lg:items-end">
            <div>
              <h1 className="font-display font-black uppercase tracking-wide text-[34px] sm:text-[52px] xl:text-[68px] leading-none">
                Launch &amp; <span className="sm:block">directory pricing</span>
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-ink-dim">
                Launch for free, or pay once to go live right away. We can also submit your product to other directories by hand.
              </p>
            </div>
            <nav aria-label="Prices on this page">
              <ul className="border-t border-hairline">
                {PRICE_LIST.map((item) => (
                  <li key={item.href} className="border-b border-hairline">
                    <a href={item.href} className={`group flex items-baseline justify-between gap-4 py-4 ${FOCUS}`}>
                      <span className="font-medium group-hover:text-signal transition-colors">{item.name}</span>
                      <span className="shrink-0 text-ink-dim tabular-nums">{item.price}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-ink-dim">
                Already ordered? <Link href="/directory-orders" className="font-medium text-signal hover:underline">Track my orders</Link>
              </p>
            </nav>
          </div>
        </header>

        <section id="directories" aria-labelledby="directories-heading" className={`scroll-mt-6 ${PANEL} grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]`}>
          <div className="p-6 sm:p-8 lg:p-10">
            <h2 id="directories-heading" className={HEADING}>Manual directory submissions</h2>
            <p className="mt-4 max-w-xl leading-relaxed text-ink-dim">
              Send us your product details and we’ll submit them by hand. You can order without launching on The Launch Feed.
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              {DIRECTORY_INCLUDES.map((detail) => (
                <li key={detail} className="flex gap-2.5"><Check />{detail}</li>
              ))}
            </ul>
          </div>
          <div className="grid border-t border-hairline sm:grid-cols-2 xl:border-t-0">
            {packages.map(({ quantity, price, days }, i) => (
              <article
                key={quantity}
                aria-labelledby={`directories-${quantity}`}
                className={`flex flex-col p-6 sm:p-8 lg:p-10 border-hairline ${i > 0 ? "border-t sm:border-t-0 sm:border-l" : "xl:border-l"}`}
              >
                <h3 id={`directories-${quantity}`} className="text-lg font-semibold">{quantity} directories</h3>
                <p className="mt-5 font-display font-black text-[64px] sm:text-[80px] leading-none">${price}</p>
                <p className="mt-3 text-sm text-ink-dim">USD, paid once. ${(price / quantity).toFixed(2)} per directory.</p>
                <p className="mt-5 mb-8 leading-relaxed">
                  We’ll submit your product to {quantity} directories within {days} business days of order confirmation.
                </p>
                {paused ? (
                  <p role="status" className="mt-auto text-sm text-signal font-medium">{pausedMessage}</p>
                ) : (
                  <Link href={orderFormPath(quantity)} className={`mt-auto h-12 px-5 text-[15px] ${i > 0 ? SOLID : OUTLINE}`}>
                    {admin ? "Start free admin order" : !available ? "Preview listing form" : test ? "Try test checkout" : `Choose ${quantity} submissions`}
                  </Link>
                )}
              </article>
            ))}
          </div>
          <p className="border-t border-hairline px-6 py-4 text-sm text-ink-dim sm:px-8 lg:px-10 xl:col-span-2">
            {admin ? "Both packages are complimentary for admins. " : !available ? "Checkout is temporarily unavailable. " : test ? "Test checkout only. No real charge. " : ""}
            Business days run Monday through Friday.
          </p>
        </section>

        <section id="launch" aria-labelledby="launch-heading" className="scroll-mt-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 id="launch-heading" className={HEADING}>Launch on The Launch Feed</h2>
              <p className="mt-3 max-w-2xl leading-relaxed text-ink-dim">
                Every plan gets a permanent page and ranks by upvotes. Paying lets you skip the wait, keep your dofollow link for good and be seen in more places.
              </p>
            </div>
            <p className="shrink-0 text-ink-dim">
              Next free batch: <strong className="font-semibold text-ink"><NextReleaseDate /></strong>
            </p>
          </div>

          {/* Phones: one card per plan, stacked. Wider screens get the comparison table below. */}
          <div className="mt-8 space-y-5 md:hidden">
            {PLANS.map((p, i) => (
              <article key={p.id} aria-labelledby={`plan-${p.id}`} className={`overflow-hidden ${PANEL}`}>
                <div className={`p-6 ${i === BEST ? "bg-signal-dim" : ""}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 id={`plan-${p.id}`} className="text-lg font-semibold">{p.name}</h3>
                    {i === BEST && <span className="text-sm font-medium text-signal">Best value</span>}
                  </div>
                  <p className="mt-4 font-display font-black text-[72px] leading-none">{p.price}</p>
                  <p className="mt-3 text-sm text-ink-dim">{p.terms}</p>
                  <Link href={p.href} className={`mt-5 w-full h-12 px-5 text-[15px] ${i === BEST ? SOLID : OUTLINE}`}>{p.cta}</Link>
                </div>
                <dl>
                  {LAUNCH_TERMS.map((r) => (
                    <div key={r.label} className="grid grid-cols-2 gap-4 border-t border-hairline px-6 py-3.5 text-[15px] leading-snug">
                      <dt className="text-ink-dim">{r.label}</dt>
                      <dd className={r.values[i] === "No" ? "text-ink-dim" : "font-medium"}>{withLaunchTime(r.values[i])}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
            <p className="text-sm text-ink-dim">One payment covers 30 days of placement. Nothing renews.</p>
          </div>

          <div className={`mt-8 hidden overflow-hidden md:block ${PANEL}`}>
            {/* Laid out as a grid, so the table roles are spelled out for screen readers. */}
            <table role="table" aria-label="What each launch plan includes" className="block w-full">
              <thead role="rowgroup" className="block">
                <tr role="row" className={TERMS_GRID}>
                  <td role="cell" className="flex items-end p-6 lg:p-8 text-sm leading-relaxed text-ink-dim">
                    One payment covers 30 days of placement. Nothing renews.
                  </td>
                  {PLANS.map((p, i) => (
                    <th
                      key={p.id}
                      role="columnheader"
                      scope="col"
                      className={`flex flex-col p-6 lg:p-8 text-left font-normal ${i === BEST ? "bg-signal-dim" : "border-l border-hairline"}`}
                    >
                      <span className="flex flex-wrap items-start justify-between gap-2 min-h-12 lg:min-h-0">
                        <span className="text-lg font-semibold leading-tight">{p.name}</span>
                        {i === BEST && <span className="hidden lg:inline text-sm font-medium text-signal">Best value</span>}
                      </span>
                      <span className="mt-5 font-display font-black text-[72px] lg:text-[96px] leading-none">{p.price}</span>
                      <span className="mt-3 text-sm text-ink-dim">{p.terms}</span>
                      <Link href={p.href} className={`mt-6 h-12 px-4 text-[15px] whitespace-nowrap ${i === BEST ? SOLID : OUTLINE}`}>{p.cta}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup" className="block">
                {LAUNCH_TERMS.map((r) => (
                  <tr key={r.label} role="row" className={`${TERMS_GRID} border-t border-hairline`}>
                    <th
                      role="rowheader"
                      scope="row"
                      className="px-6 py-5 lg:px-8 text-left text-[15px] font-medium text-ink"
                    >
                      {r.label}
                    </th>
                    {r.values.map((v, i) => (
                      <td
                        key={i}
                        role="cell"
                        className={`px-6 py-5 lg:px-8 text-[15px] leading-snug ${
                          i === BEST ? "bg-signal-dim" : "border-l border-hairline"
                        } ${i === 0 || v === "No" ? "text-ink-dim" : "font-medium text-ink"}`}
                      >
                        {withLaunchTime(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="mt-12 text-lg font-semibold">Included with every launch, free or paid</h3>
          <ul className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {EVERY_LAUNCH.map((item) => (
              <li key={item.title} className="flex gap-2.5">
                <Check />
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-1 leading-relaxed text-ink-dim">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="live-heading">
          <h2 id="live-heading" className={HEADING}>Already launched?</h2>
          <div className={`mt-8 grid lg:grid-cols-2 ${PANEL}`}>
            <div className="flex flex-col items-start p-6 sm:p-8 lg:p-10">
              <h3 className="text-lg font-semibold">Promote a live product, $5 or $10</h3>
              <p className="mt-3 mb-6 max-w-xl leading-relaxed text-ink-dim">
                Add 30 days of Featured or Premium Spotlight placement. Either one also makes your dofollow link permanent, so you no longer need our badge.
              </p>
              <Link href="/profile?tab=subscriptions" className={`mt-auto h-12 px-6 text-[15px] ${OUTLINE}`}>Promote from your dashboard</Link>
            </div>
            <div id="spotlight" className="scroll-mt-6 flex flex-col items-start border-t border-hairline p-6 sm:p-8 lg:border-l lg:border-t-0 lg:p-10">
              <h3 className="text-lg font-semibold">Sidebar Spotlight, {RAIL_PRICE} for {RAIL_DAYS_PER_BLOCK} days</h3>
              <p className="mt-3 mb-6 max-w-xl leading-relaxed text-ink-dim">
                Appear in the Spotlight list beside every board, category and product page, and in the sponsored row on phones. Book as many {RAIL_DAYS_PER_BLOCK}-day
                blocks as you need, for one product or several. It doesn’t change your link.
              </p>
              <Link href="/spotlight/book" className={`mt-auto h-12 px-6 text-[15px] ${OUTLINE}`}>Book a Spotlight slot</Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
          <div>
            <h2 id="faq-heading" className={HEADING}>Pricing questions</h2>
            <p className="mt-3 text-ink-dim">
              Something else? <Link href="/contact" className="font-medium text-signal hover:underline">Contact us</Link>
            </p>
          </div>
          <div className="border-t border-hairline">
            {FAQS.map((faq, i) => (
              <details key={faq.q} className="group border-b border-hairline" open={i === 0}>
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-6 py-5 [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                  <h3 className="text-base sm:text-lg font-medium">{faq.q}</h3>
                  <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-ink-dim transition-transform group-open:rotate-45 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                    <path d="M10 4v12M4 10h12" strokeLinecap="round" />
                  </svg>
                </summary>
                <p className="max-w-3xl pb-6 pr-8 leading-relaxed text-ink-dim">
                  {withLaunchTime(faq.a)}
                  {faq.link && <>{" "}<Link href={faq.link.href} className="font-medium text-signal hover:underline">{faq.link.label}</Link></>}
                </p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </MainLayoutShell>
  );
}
