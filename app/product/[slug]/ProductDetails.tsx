import Link from "next/link";
import { UpvoteCount } from "@/components/ui/UpvoteMark";
import { ProductLogo } from "./ProductClientView";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function externalUrl(value: unknown) {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

const panel = "rounded-2xl border border-hairline bg-card p-5 sm:p-7 space-y-5 scroll-mt-5";
const heading = "text-xl font-semibold tracking-tight text-ink";
const copy = "text-[15px] sm:text-base leading-relaxed whitespace-pre-line text-ink-dim";

export function ProductDetails({ data: d, description, tags }: { data: Record<string, unknown>; description: string; tags: string[] }) {
  const pitch = text(d.overviewPitch) || text(description);
  const features = (Array.isArray(d.features) && d.features.length ? d.features : [d.feature1, d.feature2, d.feature3]).map(text).filter(Boolean);
  const tiers = (Array.isArray(d.pricingTiers) && d.pricingTiers.length ? d.pricingTiers : [
    { name: "Free", specs: d.freePlan }, { name: "Pro", specs: d.proPlan }, { name: "Enterprise", specs: d.enterprisePlan },
  ].filter(t => text(t.specs))).filter(t => text(t?.name) || text(t?.price) || text(t?.specs));
  const faqs = (Array.isArray(d.faqs) && d.faqs.length ? d.faqs : [
    { q: d.faq1Q, a: d.faq1A }, { q: d.faq2Q, a: d.faq2A },
  ]).filter(f => text(f?.q) && text(f?.a));
  const email = text(d.supportEmail);
  const support = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  const resources = [["GitHub", externalUrl(d.githubUrl)], ["API docs", externalUrl(d.apiUrl)]].filter(([,url]) => url);
  const groups = [
    { name: "Technology", rows: [["Built with", d.techStack], ["Hosting", d.infraHosting], ["Security", d.securityStandards]] },
    { name: "Founder story", rows: [["How it started", d.originStory], ["Vision", d.makerThesis]] },
    { name: "Updates", rows: [["Version", d.latestVersion], ["What’s new", d.latestChangelog], ["Q3 roadmap", d.roadmapQ3], ["Q4 roadmap", d.roadmapQ4]] },
  ].map(group => ({ ...group, rows: group.rows.filter(([,value]) => text(value)) })).filter(group => group.rows.length);

  return <>
    {(pitch || features.length > 0 || text(d.targetAudience) || tags.length > 0 || resources.length > 0) && (
      <section className={panel} id="overview">
        <h2 className={heading}>Overview</h2>
        {pitch && <p className={copy}>{pitch}</p>}
        {text(d.targetAudience) && <p className={copy}><strong className="text-ink font-semibold">Who it’s for</strong><br />{text(d.targetAudience)}</p>}
        {features.length > 0 && <div>
          <h3 className="font-semibold mb-3">Key features</h3>
          <ul className="space-y-3">
            {features.map((feature, i) => <li key={i} className="flex gap-3 items-start">
              <span aria-hidden className="mt-0.5 grid place-items-center shrink-0 size-5 bg-signal-dim text-signal rounded-full text-xs">✓</span>
              <span className={copy}>{feature}</span>
            </li>)}
          </ul>
        </div>}
        {(tags.length > 0 || resources.length > 0) && <div className="flex flex-wrap items-center gap-2">
          {tags.map(tag => <span key={tag} className="rounded-lg bg-surface px-2.5 py-1 text-xs text-ink-dim">{tag}</span>)}
          {resources.map(([label, url]) => <a key={label} href={url!} target="_blank" rel="noopener noreferrer" className="text-signal text-sm font-medium px-1 hover:underline">{label} ↗</a>)}
        </div>}
      </section>
    )}
    {tiers.length > 0 && <section className={panel} id="plans">
      <h2 className={heading}>Pricing</h2>
      <dl className="divide-y divide-hairline">{tiers.map((tier, i) => (
        <div key={i} className="py-4 first:pt-0 last:pb-0">
          <dt className="flex items-baseline justify-between gap-3 font-semibold">{text(tier.name)}<span className="text-signal">{text(tier.price)}</span></dt>
          {text(tier.specs) && <dd className={copy}>{text(tier.specs)}</dd>}
        </div>
      ))}</dl>
    </section>}
    {(groups.length > 0 || faqs.length > 0 || support) && <section className={panel}>
      <h2 className={heading}>Product details</h2>
      <div className="divide-y divide-hairline">
        {groups.map(({ name, rows }) => (
          <details key={name} className="group py-4 first:pt-0 last:pb-0">
            <summary className="flex items-center justify-between cursor-pointer font-medium">{name}<span aria-hidden className="text-signal text-lg group-open:rotate-45">+</span></summary>
            <dl>{rows.map(([label, value]) => <div key={text(label)} className="mt-4"><dt className="font-semibold text-sm">{text(label)}</dt><dd className={copy}>{text(value)}</dd></div>)}</dl>
          </details>
        ))}
        {faqs.map(({q,a}, i) => <details key={i} className="group py-4 first:pt-0 last:pb-0">
          <summary className="flex items-center justify-between gap-3 cursor-pointer font-medium">{text(q)}<span aria-hidden className="text-signal text-lg group-open:rotate-45">+</span></summary>
          <p className={copy}>{text(a)}</p>
        </details>)}
      </div>
      {support && <a className="block text-sm text-signal hover:underline" href={`mailto:${support}`}>Contact support · {support} ↗</a>}
    </section>}
  </>;
}

type RelatedProduct = { slug: string; name: string; logoUrl: string | null; tagline: string; categoryName: string; voteCount: number };

export function RelatedProducts({ products, category }: { products: RelatedProduct[]; category?: string }) {
  if (!products.length) return null;
  const grid = (items: RelatedProduct[]) => <ul className="grid sm:grid-cols-2 gap-3">
    {items.map(product => <li key={product.slug} className="min-w-0">
      <Link href={`/product/${product.slug}`} prefetch={false} className="flex flex-col h-full gap-3 rounded-2xl bg-card border border-hairline hover:border-signal/50 hover:shadow-card p-4 group">
        <div className="flex items-center gap-3">
          <span className="grid place-items-center size-11 shrink-0 rounded-xl bg-surface ring-1 ring-hairline overflow-hidden"><ProductLogo name={product.name} src={product.logoUrl} /></span>
          <div className="min-w-0 flex-1"><h3 className="font-semibold text-ink group-hover:text-signal truncate">{product.name}</h3><span className="block truncate text-xs text-ink-dim">{product.categoryName}</span></div>
          <UpvoteCount count={product.voteCount} className="text-xs text-ink-dim" />
        </div>
        <p className="text-sm text-ink-dim line-clamp-2">{product.tagline}</p>
      </Link>
    </li>)}
  </ul>;
  return <section className="space-y-4">
    <div className="flex justify-between items-center gap-3"><h2 className={heading}>More to explore</h2>{category && <Link href={`/category/${category}`} className="text-signal text-sm font-medium hover:underline">View category →</Link>}</div>
    {grid(products.slice(0, 4))}
    {products.length > 4 && <details><summary className="cursor-pointer text-sm font-medium mb-3 text-ink-dim hover:text-signal">More products ({products.length - 4})</summary>{grid(products.slice(4))}</details>}
  </section>;
}
