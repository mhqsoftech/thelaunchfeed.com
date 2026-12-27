import { publicDetails } from "@/lib/free-launch";
import type { Metadata } from "next";
import { clip } from "@/lib/seo/text";
import { notFound } from "next/navigation";
import { getProductBySlug, getSimilarProducts } from "@/lib/queries/products";
import { listCommentsForSlug } from "@/app/actions/comments";
import { getAccoladeDetails } from "@/lib/awards";
import { computeAwardsForProductTimegated } from "@/lib/queries/awards";
import Link from "next/link";
import { founderLinks } from "@/lib/founder-links";
import { goHref } from "@/lib/outbound/links";
import { OutboundLink } from "@/components/ui/OutboundLink";
import PrimaryCTA from "@/components/ui/PrimaryCTA";
import ProductComments from "@/app/components/ProductComments";
import { ProductActions, ProductLogo, Awards, FounderTools, Revenue } from "./ProductClientView";
import ProductGallery from "./ProductGallery";
import { ProductDetails, RelatedProducts, externalUrl } from "./ProductDetails";
import { breadcrumb, ORG_ID, WEBSITE_ID, SITE_URL, SITE_NAME } from "@/lib/seo/schema";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cleanSlug = decodeURIComponent(slug).trim();
  const product = await getProductBySlug(cleanSlug);
  if (!product) {
    return {
      title: "Product Not Found - The Launch Feed",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").replace(/\/+$/, "");
  const canonicalUrl = `${siteUrl}/product/${product.slug}`;
  // Lead with the tagline (what it is), then the description, cut to what
  // search results show.
  const tagline = (product.tagline || "").trim().replace(/[.\s]+$/, "");
  const description = clip(
    [tagline, product.description].filter(Boolean).join(". ") ||
      `${product.name} on The Launch Feed: product details, maker and community upvotes.`,
    160,
  );
  // Social cards come from ./opengraph-image.tsx (a PNG with the logo,
  // tagline and votes); maker uploads are AVIF, which most crawlers ignore.
  // "Name: tagline" matches what people search for and reads better in
  // results and AI citations than a generic "Product" label.
  const pageTitle = tagline
    ? `${product.name}: ${clip(tagline, Math.max(20, 60 - product.name.length))} | The Launch Feed`
    : `${product.name} | The Launch Feed`;
  return {
    title: pageTitle,
    description,
    keywords: [
      product.name,
      product.category?.name || "Software",
      ...(product.tags || []),
      "The Launch Feed",
      "tech product launch",
      "software architecture",
      "360 degree product specs",
      "developer tools",
      "SaaS discovery",
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      title: pageTitle,
      description,
      siteName: "The Launch Feed",
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      creator: product.owner.isProfilePublic && product.owner.twitterHandle ? `@${product.owner.twitterHandle.replace(/^@/, "")}` : "@thelaunchfeed",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = decodeURIComponent(slug).trim();
  const p = await getProductBySlug(cleanSlug);
  if (!p) notFound();

  // Public render only — vote/save state hydrates client-side from /api/me
  // via SessionBridge, so the page can be ISR-cached at the edge.
  const [similarProducts, initialComments, earned] = await Promise.all([
    getSimilarProducts(p.categoryId, p.id).catch(() => []),
    listCommentsForSlug(cleanSlug).catch(() => []),
    computeAwardsForProductTimegated(p),
  ]);

  const maker = p.owner.isProfilePublic && p.owner.username ? p.owner : null;
  const isRevenueVerified = !!(maker?.showRevenuePublic && p.revenue?.isVerified &&
    p.revenue.displayMode === "EXACT" && p.revenue.connection?.status === "ACTIVE");
  const mrrCents = isRevenueVerified ? (p.revenue?.mrrCents ?? 0) : 0;
  const totalRevenueCents = isRevenueVerified ? (p.revenue?.totalRevenueCents ?? 0) : 0;
  let revenueFormatted = "";
  if (isRevenueVerified && mrrCents > 0) {
    if (mrrCents >= 100000) {
      revenueFormatted = `$${(mrrCents / 100000).toFixed(1)}K / mo`;
    } else {
      const dollars = mrrCents / 100;
      revenueFormatted = `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)} / mo`;
    }
  }

  const rawProv = p.revenue?.connection?.provider || "STRIPE";
  const revenueProvider =
    rawProv.charAt(0).toUpperCase() + rawProv.slice(1).toLowerCase();

  const rawAwards = earned.filter(id => id !== "revenue" || !!revenueFormatted);
  const awards = getAccoladeDetails(rawAwards, p.slug, { revenueFormatted })
    .filter(item => item.id !== "launch")
    .map(({id, shortTag, title, downloadUrl, badgeAwardParam}) => ({id, shortTag, title, downloadUrl, badgeAwardParam}));
  const siteUrl = SITE_URL;
  const productUrl = `${siteUrl}/product/${p.slug}`;
  const founderPath = maker ? `/founder/${encodeURIComponent(maker.username)}` : "";
  const founderUrl = siteUrl + founderPath;
  const links = maker ? founderLinks({ website: externalUrl(maker.websiteUrl) || "", twitter: maker.twitterHandle, github: maker.githubHandle }) : [];
  const founderSameAs = links.map(link => link.url);
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const launchedIso = new Date(p.launchedAt).toISOString();
  const updatedIso = new Date(p.updatedAt || p.launchedAt).toISOString();

  // Structured Data (JSON-LD) for search engines and AI answer engines.
  // Only facts the maker actually entered — no invented ratings or prices.
  const d = publicDetails(p.details) || {};
  const ogImage = `${productUrl}/opengraph-image`;
  const features: string[] = Array.isArray(d.features) ? d.features.filter((f: unknown) => typeof f === "string" && f.trim()) : [];
  const faqs: Array<{ q: string; a: string }> = Array.isArray(d.faqs)
    ? d.faqs.filter((f: any) => f && typeof f.q === "string" && typeof f.a === "string" && f.q.trim() && f.a.trim())
    : [];
  const offers = (Array.isArray(d.pricingTiers) ? d.pricingTiers : [])
    .map((t: any) => {
      const raw = String(t?.price ?? "").trim();
      const free = /^(free|\$?0(\.0+)?)(\b|\/|$)/i.test(raw);
      const num = free ? 0 : Number((raw.match(/\d+(?:\.\d+)?/) || [])[0]);
      if (!raw || !Number.isFinite(num)) return null;
      return {
        "@type": "Offer",
        name: String(t?.name || (free ? "Free" : "Paid")).slice(0, 60),
        price: num.toFixed(2),
        priceCurrency: "USD",
        ...(t?.specs ? { description: String(t.specs).slice(0, 200) } : {}),
      };
    })
    .filter(Boolean);
  // Bare URLs (no ?ref= tracking) so search engines can match the entity.
  const bareUrl = (u: unknown) => {
    if (typeof u !== "string" || !/^https?:\/\//i.test(u)) return null;
    try {
      const x = new URL(u);
      x.search = "";
      x.hash = "";
      return x.toString();
    } catch {
      return null;
    }
  };
  const absUrl = (u: string | null | undefined) => (!u ? null : /^https?:\/\//i.test(u) ? u : `${siteUrl}${u.startsWith("/") ? "" : "/"}${u}`);
  const productSameAs = [bareUrl(p.websiteUrl), bareUrl(d.githubUrl)].filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ItemPage",
        "@id": `${productUrl}#webpage`,
        url: productUrl,
        name: `${p.name} - Product | ${SITE_NAME}`,
        description: p.tagline,
        inLanguage: "en",
        isPartOf: { "@id": WEBSITE_ID },
        mainEntity: { "@id": `${productUrl}#software` },
        primaryImageOfPage: { "@type": "ImageObject", url: ogImage, width: 1200, height: 630 },
        datePublished: launchedIso,
        dateModified: updatedIso,
        breadcrumb: { "@id": `${productUrl}#breadcrumb` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${productUrl}#software`,
        name: p.name,
        headline: p.tagline,
        description: p.description || p.tagline,
        url: productUrl,
        ...(productSameAs.length ? { sameAs: productSameAs } : {}),
        applicationCategory: p.category?.name || "BusinessApplication",
        operatingSystem: "Web",
        image: [ogImage, ...(p.logoUrl ? [absUrl(p.logoUrl)] : [])],
        ...((p.screenshots ?? []).length ? { screenshot: (p.screenshots ?? []).slice(0, 4).map(absUrl) } : {}),
        ...(features.length ? { featureList: features.slice(0, 12).join(", ") } : {}),
        ...(typeof d.latestVersion === "string" && d.latestVersion.trim() ? { softwareVersion: d.latestVersion.trim() } : {}),
        ...((p.tags ?? []).length ? { keywords: (p.tags ?? []).join(", ") } : {}),
        datePublished: launchedIso,
        dateModified: updatedIso,
        publisher: { "@id": ORG_ID },
        ...(maker && { author: {
          "@type": "Person",
          "@id": `${founderUrl}#person`,
          name: p.owner.name || p.owner.username,
          url: founderUrl,
          ...(founderSameAs.length ? { sameAs: founderSameAs } : {}),
        } }),
        interactionStatistic: [
          { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: p.voteCount },
          { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: initialComments.length },
        ],
        ...(offers.length ? { offers } : {}),
      },
      ...(faqs.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${productUrl}#faq`,
              isPartOf: { "@id": `${productUrl}#webpage` },
              mainEntity: faqs.slice(0, 10).map((f) => ({
                "@type": "Question",
                name: f.q.trim(),
                acceptedAnswer: { "@type": "Answer", text: f.a.trim() },
              })),
            },
          ]
        : []),
      {
        ...breadcrumb([
          { name: "Home", url: siteUrl },
          {
            name: p.category?.name || "Products",
            url: p.category?.slug
              ? `${siteUrl}/category/${p.category.slug}`
              : `${siteUrl}/`,
          },
          { name: p.name, url: productUrl },
        ]),
        "@id": `${productUrl}#breadcrumb`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <article className="product-type mx-auto max-w-4xl min-w-0 text-ink space-y-6 sm:space-y-8 [overflow-wrap:anywhere]">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-ink-dim mb-4">
          <Link href="/" className="shrink-0 hover:text-signal">Launch Feed</Link>
          {p.category?.slug && <><span aria-hidden>/</span><Link className="truncate hover:text-signal" href={`/category/${p.category.slug}`}>{p.category.name}</Link></>}
          <span aria-hidden>/</span><span className="truncate text-ink" aria-current="page">{p.name}</span>
        </nav>

        <header className="relative overflow-hidden rounded-3xl border border-hairline bg-card shadow-card">
          <div aria-hidden className="absolute top-0 right-0 text-signal opacity-15 sm:opacity-25 w-32 h-28 sm:w-56 sm:h-44"
            style={{ background: "radial-gradient(currentColor 1px,transparent 1.5px) 0 0/9px 9px", maskImage: "radial-gradient(ellipse at top right,black 4%, transparent 74%)" }} />
          <div className="relative p-4 sm:p-7 space-y-5 sm:space-y-6">
            <div className="flex gap-4 sm:gap-5 sm:items-center">
              <div className="grid place-items-center size-16 sm:size-[88px] shrink-0 text-4xl rounded-2xl sm:rounded-[22px] bg-surface overflow-hidden ring-1 ring-hairline shadow-card">
                <ProductLogo src={p.logoUrl} name={p.name} priority />
              </div>
              <div className="min-w-0">
                <h1 className="text-[28px] sm:text-4xl leading-tight font-semibold tracking-tight">{p.name}</h1>
                <p className="mt-1.5 text-[15px] sm:text-lg leading-snug text-ink-dim">{p.tagline}</p>
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-y-2 gap-x-3 text-xs text-ink-dim">
              {maker && <Link href={founderPath} className="inline-flex items-center gap-2 hover:text-signal font-medium text-ink">
                <span className="size-6 grid place-items-center rounded-full bg-signal-dim overflow-hidden"><ProductLogo name={maker.name || maker.username} src={maker.image} /></span>
                {maker.name || maker.username}
              </Link>}
              <time dateTime={launchedIso} title={`Updated ${formatDate(updatedIso)}`}>Launched {formatDate(launchedIso)}</time>
              <a href="#comments" aria-label={`Discussion, ${initialComments.length} comments`} className="hover:text-signal inline-flex items-center gap-1.5">
                <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round"><path d="M3 4h18v13H9l-6 4z"/></svg>
                {initialComments.length || "Discuss"}
              </a>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-3 text-[13px] sm:text-sm flex-wrap">
              {p.websiteUrl && <OutboundLink href={p.websiteUrl} goHref={goHref(p.slug, "product_page")} rel={d.backlinkRel === "nofollow" ? "nofollow noopener" : "noopener"}
                className="inline-flex h-11 flex-1 sm:flex-none px-2.5 sm:px-6 items-center justify-center gap-1 sm:gap-2 bg-signal text-on-signal rounded-xl font-semibold hover:brightness-110">
                <span>Visit<span className="hidden min-[380px]:inline"> website</span></span>
                <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M5 19 19 5M6 5h13v13"/></svg>
              </OutboundLink>}
              <ProductActions key={p.id} id={p.id} votes={p.voteCount} />
            </div>
          </div>
          {awards.length > 0 && <div className="flex items-center gap-2 flex-wrap border-t border-hairline px-4 py-3 sm:px-7">
            <Awards awards={awards} ownerId={p.ownerId} slug={p.slug} />
          </div>}
        </header>

        <ProductGallery key={p.slug} name={p.name} screenshots={p.screenshots || []} video={externalUrl(p.videoUrl)} />
        <ProductDetails description={p.description} data={d} tags={p.tags || []} />
        {revenueFormatted && <Revenue revenueFormatted={revenueFormatted} mrrCents={mrrCents} totalRevenueCents={totalRevenueCents} providerName={revenueProvider} />}
        {maker && <section className="rounded-2xl border border-hairline bg-card p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Meet the founder</h2>
          <Link href={founderPath} className="group flex items-center gap-3">
            <span className="size-14 grid place-items-center shrink-0 text-xl bg-signal-dim rounded-full overflow-hidden"><ProductLogo name={maker.name || maker.username} src={maker.image} /></span>
            <span className="flex-1">
              <span className="block font-semibold group-hover:text-signal">{maker.name || maker.username}</span>
              <span className="block text-sm text-ink-dim">@{maker.username}{maker.title && ` · ${maker.title}`}</span>
            </span>
            <span className="text-signal" aria-hidden>↗</span>
          </Link>
          {maker.bio && <p className="text-sm leading-relaxed text-ink-dim line-clamp-4">{maker.bio}</p>}
          {links.length > 0 && <div className="flex flex-wrap gap-4">{links.map(link => <a key={link.url} href={link.url} rel="noopener noreferrer" target="_blank" className="text-sm text-signal font-medium hover:underline">{link.label} ↗</a>)}</div>}
        </section>}
        <FounderTools product={{ ownerId: p.ownerId, slug: p.slug, name: p.name, votes: p.voteCount, revenue: revenueFormatted }} eligibleAwards={rawAwards} />
        <ProductComments productSlug={p.slug} productName={p.name} makerHandle={maker?.username} initialComments={initialComments} />
        <RelatedProducts products={similarProducts} category={p.category?.slug} />
        <PrimaryCTA variant="product" />
      </article>
    </>
  );
}
