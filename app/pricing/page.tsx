import { ordersPaused } from "@/lib/directory-orders/settings";
import type { Metadata } from "next";
import Link from "next/link";
import MainLayoutShell from "@/app/MainLayoutShell";
import { withLaunchTime } from "@/components/ui/withLaunchTime";
import { Card, Crumbs, FaqSection, H2 } from "@/components/seo/LandingParts";
import { ORG_ID, SITE_URL, breadcrumb, webPageNode } from "@/lib/seo/schema";
import {
  CONTENT_UPDATED_ISO,
  FAQ_BACKLINK,
  FAQ_IS_FREE,
  FREE_LAUNCH_UPVOTES,
  LAUNCH_TIME_IST,
  faqPageNode,
  type Faq,
} from "@/lib/seo/facts";
import { RAIL_DAYS_PER_BLOCK, RAIL_PRICE_PER_BLOCK_CENTS } from "@/lib/rail-spotlight-shared";
import { connection } from "next/server";
import { directoryAccess } from "@/lib/directory-orders/access";
import { packages, orderFormPath, pausedMessage } from "@/lib/directory-orders/shared";

const PATH = "/pricing";
const PAGE_URL = `${SITE_URL}${PATH}`;
const RAIL_PRICE = `$${RAIL_PRICE_PER_BLOCK_CENTS / 100}`;
const TITLE = "Pricing: Launch Free or Get Featured from $5 | The Launch Feed";
const DESCRIPTION = `Launch your product free, or pay once: $5 for 30 days in the Featured ticker, $10 for Featured plus Spotlight, or ${RAIL_PRICE} per ${RAIL_DAYS_PER_BLOCK} days in the sidebar Spotlight. No subscriptions.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PAGE_URL, type: "website", siteName: "The Launch Feed" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, creator: "@thelaunchfeed" },
};

type Plan = {
  id: string;
  name: string;
  price: string;
  per: string;
  blurb: string;
  perks: string[];
  cta: { href: string; label: string };
  highlight?: boolean;
  tag?: string;
};

// Perks mirror the tier cards on /submit (app/submit/SubmitClientView.tsx).
const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free launch",
    price: "$0",
    per: "",
    blurb: `Add our badge to your site and upvote ${FREE_LAUNCH_UPVOTES} new launches.`,
    perks: [
      `Live on the board at ${LAUNCH_TIME_IST} on your launch day`,
      "Permanent product page and founder profile",
      "Launch announcement on our social channels",
      "Winner badges if you finish in the top 3",
      "Dofollow link while our badge stays on your site",
    ],
    cta: { href: "/submit?plan=0", label: "Launch free" },
  },
  {
    id: "featured",
    name: "Featured",
    price: "$5",
    per: "one-time",
    blurb: "Skip the badge and upvote steps and go live as soon as payment clears.",
    perks: [
      "Everything in Free",
      "30 days in the Featured ticker on every page",
      "Ticker links straight to your website",
      "Dofollow link, no badge required",
    ],
    cta: { href: "/submit?plan=5", label: "Launch with Featured" },
  },
  {
    id: "premium",
    name: "Premium Spotlight",
    price: "$10",
    per: "one-time",
    blurb: "Two placements for 30 days, shown ahead of free listings.",
    perks: [
      "Everything in Featured",
      "30 days in the Featured ticker on every page",
      "30 days in the Spotlight rail (sidebar on desktop, top strip on phones)",
      "Shown ahead of free listings in both placements",
    ],
    cta: { href: "/submit?plan=10", label: "Launch with Spotlight" },
    highlight: true,
    tag: "Best value",
  },
];

const ROWS: Array<{ label: string; values: [string, string, string] }> = [
  { label: "Price", values: ["$0", "$5 once", "$10 once"] },
  { label: "Goes live", values: [`${LAUNCH_TIME_IST} batch on your launch day`, "As soon as payment clears", "As soon as payment clears"] },
  { label: "Badge and upvote steps", values: ["Required", "Not needed", "Not needed"] },
  { label: "Featured ticker on every page", values: ["No", "30 days", "30 days"] },
  { label: "Spotlight rail", values: ["No", "No", "30 days"] },
  { label: "Link to your site", values: ["Dofollow while badge stays", "Dofollow", "Dofollow"] },
  { label: "Ranks on the leaderboards by upvotes", values: ["Yes", "Yes", "Yes"] },
];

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
    a: "Yes. Open your dashboard and choose Featured or Premium Spotlight for any of your live products, or book the sidebar Spotlight for as many 3-day blocks as you like.",
    link: { href: "/profile?tab=subscriptions", label: "Open your dashboard" },
  },
  {
    q: "Is every launch reviewed?",
    a: `Yes. Every submission is reviewed manually before it goes live. Once approved, a launch is published no later than ${LAUNCH_TIME_IST} on its launch day.`,
  },
  FAQ_IS_FREE,
  FAQ_BACKLINK,
];

export default async function PricingPage() {
  await connection();
  const { user: directoryAdmin } = await directoryAccess();
  const paused = !!directoryAdmin && await ordersPaused();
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
      <div className="max-w-5xl mx-auto py-6 sm:py-10 px-4 sm:px-6 space-y-6 text-ink">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Pricing" }]} />

        {!directoryAdmin ? (
          <header className="max-w-3xl">
            <h1 className="font-display font-black uppercase tracking-wide text-[28px] sm:text-[40px] leading-[1.04]">
              Launch free, or get seen for 30 days
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">
              {withLaunchTime(
                `Every product can launch for free. Paid options are one-time payments with no subscription: they skip the badge and upvote steps, go live as soon as payment clears, and keep your product in front of every visitor for 30 days.`,
              )}
            </p>
          </header>
        ) : (
          <>
            <header className="max-w-3xl">
              <h1 className="font-display font-black uppercase tracking-wide text-[28px] sm:text-[40px] leading-[1.04]">
                Launch &amp; directory pricing
              </h1>
              <div className="flex flex-wrap gap-x-5 gap-y-2 mt-4 text-sm font-semibold text-signal">
                <a href="#directories">Manual submissions ↓</a>
                <a href="#launch">Launch plans ↓</a>
                <Link href="/directory-orders">Track my orders →</Link>
              </div>
            </header>

            <section id="directories" className="scroll-mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold">Manual directory submissions</h2>
                <p className="text-sm text-ink-dim mt-1 max-w-3xl leading-relaxed">
                  Send us your product details and we’ll submit them by hand. Track every submission with a timestamp and screenshot.
                  You can order without launching on The Launch Feed.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {packages.map(({ quantity, price, days }) => (
                  <article key={quantity} className={`flex flex-col rounded-2xl border p-5 sm:p-6 bg-card ${quantity === 110 ? "border-signal/50" : "border-hairline"}`}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-lg">{quantity} directories</h3>
                      <span className="text-xs font-mono text-ink-dim">${(price / quantity).toFixed(2)} each</span>
                    </div>
                    <p className="my-4 text-sm text-ink-dim">
                      <strong className="font-display text-5xl text-ink mr-2">${price}</strong> USD once
                    </p>
                    <p className="mb-4 text-sm font-semibold leading-relaxed">
                      We’ll submit your product to {quantity} directories within {days} business days of order confirmation.
                    </p>
                    <ul className="space-y-2 text-sm mb-5 text-ink-dim">
                      {[
                        "One product, submitted by hand",
                        "Directories matched to your product",
                        "No directory fees or required footer badges",
                        "Live status and screenshot proof for each submission",
                      ].map(detail => <li className="flex gap-2" key={detail}><span className="text-signal" aria-hidden>✓</span>{detail}</li>)}
                    </ul>
                    {paused ? <p role="status" className="mt-auto text-sm text-signal font-medium">{pausedMessage}</p> : <Link href={orderFormPath(quantity)} className="flex mt-auto justify-center items-center h-11 rounded-full bg-signal text-white text-sm font-semibold hover:brightness-110">
                      Choose {quantity} submissions →
                    </Link>}
                  </article>
                ))}
              </div>
              <p className="text-xs text-ink-dim leading-relaxed">Admin preview · Both packages are complimentary for admins. Business days run Monday through Friday.</p>
            </section>

            <h2 id="launch" className="text-xl font-bold pt-4 border-t border-hairline">Launch on The Launch Feed</h2>
          </>
        )}
        <ul className="grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <li
              key={p.id}
              className={`relative flex flex-col rounded-[calc(var(--radius-card)+4px)] border bg-card p-6 ${
                p.highlight ? "border-signal/60 shadow-[0_16px_40px_-28px_var(--color-signal)]" : "border-hairline"
              }`}
            >
              {p.tag && (
                <span className="absolute -top-3 left-6 rounded-full bg-signal px-3 py-1 text-xs font-semibold text-white">{p.tag}</span>
              )}
              <h2 className="font-semibold text-ink">{p.name}</h2>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-display font-black text-5xl leading-none">{p.price}</span>
                {p.per && <span className="text-sm text-ink-faint">{p.per}</span>}
              </p>
              <p className="mt-3 text-sm text-ink-dim leading-relaxed">{p.blurb}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {p.perks.map((perk) => (
                  <li key={perk} className="flex gap-2">
                    <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-signal" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="text-ink">{withLaunchTime(perk)}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={p.cta.href}
                className={`mt-6 inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition ${
                  p.highlight ? "bg-signal text-white hover:brightness-110" : "border border-hairline text-ink hover:bg-surface"
                }`}
              >
                {p.cta.label}
              </Link>
            </li>
          ))}
        </ul>

        <Card labelledBy="rail-heading">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <H2 id="rail-heading">Sidebar Spotlight, {RAIL_PRICE} for {RAIL_DAYS_PER_BLOCK} days</H2>
              <p className="mt-2 text-sm text-ink-dim leading-relaxed max-w-2xl">
                Put any live product in the Spotlight list above &ldquo;Top by category&rdquo; on every board, category and
                product page, and in the sponsored row on phones. Book as many {RAIL_DAYS_PER_BLOCK}-day blocks as you
                need, for one product or several.
              </p>
            </div>
            <Link
              href="/spotlight/book"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-hairline px-5 text-sm font-semibold text-ink hover:bg-surface"
            >
              Book a Spotlight slot
            </Link>
          </div>
        </Card>

        <Card labelledBy="compare-heading">
          <H2 id="compare-heading">Compare the launch options</H2>
          <div className="mt-4 -mx-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-faint">
                  <th scope="col" className="px-2 py-2 font-medium">&nbsp;</th>
                  <th scope="col" className="px-2 py-2 font-medium">Free</th>
                  <th scope="col" className="px-2 py-2 font-medium">Featured</th>
                  <th scope="col" className="px-2 py-2 font-medium text-signal">Premium Spotlight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {ROWS.map((r) => (
                  <tr key={r.label} className="align-top">
                    <th scope="row" className="px-2 py-3 text-left font-semibold text-ink">{r.label}</th>
                    {r.values.map((v, i) => (
                      <td key={i} className={`px-2 py-3 ${i === 2 ? "text-ink" : "text-ink-dim"}`}>{withLaunchTime(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-ink-dim">
            Already launched?{" "}
            <Link href="/profile?tab=subscriptions" className="font-medium text-signal hover:underline">
              Promote a live product from your dashboard
            </Link>
            .
          </p>
        </Card>

        <FaqSection faqs={FAQS} heading="Pricing questions" />
      </div>
    </MainLayoutShell>
  );
}
