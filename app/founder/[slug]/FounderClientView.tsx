"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MainLayoutShell from "@/app/MainLayoutShell";
import { getStoredSession } from "@/app/data";
import VerifiedRevenueChart from "@/app/components/VerifiedRevenueChart";
import PrimaryCTA from "@/components/ui/PrimaryCTA";
import type { SuggestedFounder } from "@/lib/queries/user";
import type { ViewFounder } from "@/lib/queries/founderView";
import { founderLinks } from "@/lib/founder-links";
import { founderLevelForPoints, FounderLevelBreakdownModal } from "@/app/components/FounderLevelBadge";

function FounderAvatar({
  src,
  name,
  className = "w-full h-full object-cover",
  fallbackClassName = "font-mono font-bold text-ink",
}: {
  src?: string | null;
  name: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || name.slice(0, 2).toUpperCase();

  if (!src || failedSrc === src) {
    return <span className={fallbackClassName}>{initials}</span>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img width="64" height="64"
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      className={className}
      ref={image => { if (image?.complete && !image.naturalWidth) setFailedSrc(src); }}
      onError={() => setFailedSrc(src)}
    />
  );
}

function date(value: string, day = false) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short", year: "numeric", day: day ? "numeric" : undefined, timeZone: "UTC",
  });
}

function CopyLink() {
  const [status, setStatus] = useState("Copy link");
  useEffect(() => {
    if (status === "Copy link") return;
    const timer = setTimeout(() => setStatus("Copy link"), 2500);
    return () => clearTimeout(timer);
  }, [status]);
  return (
    <button type="button" className="shrink-0 flex items-center gap-1.5 py-2 hover:text-signal cursor-pointer" aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.origin + location.pathname);
          setStatus("Link copied");
        } catch { setStatus("Copy unavailable"); }
      }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5m2 6a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19" />
      </svg>
      {status}
    </button>
  );
}

type Props = { founder: ViewFounder; suggestedFounders?: SuggestedFounder[]; onExitPreview?: () => void };

export function FounderProfileContent({ founder, suggestedFounders = [], onExitPreview }: Props) {
  const [showLevel, setShowLevel] = useState(false);
  const score = founderLevelForPoints(founder.points);
  const links = founderLinks(founder);
  const products = founder.products;
  const categories = new Map(products.flatMap(p => p.category ? [[p.category.slug, p.category.name] as const] : []));
  const comments = products.reduce((total, p) => total + p.commentCount, 0);
  const stats = [["Products", products.length], ["Upvotes", founder.totalVotes], ["Comments", comments]] as const;

  return (
    <div className="w-full max-w-4xl mx-auto min-w-0 space-y-8 pb-6 [overflow-wrap:anywhere]">
      <article>
        {!onExitPreview && (
          <div className="flex justify-between items-center gap-4 mb-3 text-[13px] text-ink-dim">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0">
              <Link href="/" className="hover:text-signal">Home</Link><span aria-hidden="true">/</span>
              <Link href="/founders" className="hover:text-signal">Founders</Link><span aria-hidden="true">/</span>
              <span aria-current="page" className="text-ink truncate">{founder.name}</span>
            </nav>
            <CopyLink />
          </div>
        )}
        <header className="bg-card border border-hairline rounded-2xl shadow-card overflow-hidden">
          <div className="relative px-5 sm:px-7 pt-6 sm:pt-8 pb-6 isolate">
            <div aria-hidden="true" className="absolute -z-10 -top-24 -right-14 w-64 h-64 sm:w-96 sm:h-80 text-signal-bright opacity-40"
              style={{ backgroundImage: "radial-gradient(currentColor 1.3px, transparent 1.5px)", backgroundSize: "9px 9px",
                maskImage: "radial-gradient(ellipse at 80% 26%, black 8%, transparent 69%)" }} />
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-signal-dim shrink-0 grid place-items-center ring-1 ring-hairline">
                <FounderAvatar src={founder.image} name={founder.name} fallbackClassName="text-3xl sm:text-5xl text-signal font-display font-black" />
              </div>
              <div className="min-w-0">
                <span className="text-signal font-mono text-xs sm:text-sm">{founder.handle}</span>
                <h1 className="text-[26px] sm:text-4xl font-semibold leading-tight tracking-tight text-ink mt-1">{founder.name}</h1>
                {founder.title && <p className="text-sm sm:text-base mt-1 text-ink-dim">{founder.title}</p>}
                <p className="text-xs text-ink-dim mt-2">Joined <time dateTime={founder.joinedAt}>{date(founder.joinedAt)}</time></p>
              </div>
            </div>
            {(founder.bio || products.length > 0) && (
              <section className="mt-6">
                <h2 className="text-sm text-ink font-semibold">About <span className="sr-only">{founder.name}</span></h2>
                <p className="mt-1.5 whitespace-pre-line text-ink-dim text-[15px] sm:text-base leading-relaxed">
                  {founder.bio || <>{founder.name} launched {products.slice(0, 3).map((p, i) => (
                    <span key={p.slug}>{i > 0 && (i === Math.min(2, products.length - 1) ? " and " : ", ")}
                      <Link className="text-ink underline decoration-hairline underline-offset-4 hover:text-signal" href={`/product/${p.slug}`}>{p.name}</Link>
                    </span>
                  ))} on The Launch Feed.</>}
                </p>
              </section>
            )}
            {links.length > 0 && <div className="flex flex-wrap gap-2 mt-5">
              {links.map(link => (
                <a key={link.label} href={link.url} target="_blank" rel="me ugc noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-hairline px-3.5 py-2 text-[13px] font-medium text-ink hover:text-signal hover:border-signal/40">
                  {link.label}<span aria-hidden="true" className="text-ink-dim">↗</span>
                </a>
              ))}
            </div>}
          </div>
          <div className="border-t border-hairline bg-surface/40 grid grid-cols-3 sm:grid-cols-[1fr_1fr_1fr_1.55fr]">
            {stats.map(([label, value]) => (
              <div key={label} className="py-4 sm:py-5 text-center sm:text-left sm:pl-6">
                <p className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-ink">{value.toLocaleString("en-US")}</p>
                <p className="text-xs sm:text-[13px] text-ink-dim">{label}</p>
              </div>
            ))}
            <button type="button" onClick={() => setShowLevel(true)}
              className="cursor-pointer col-span-3 sm:col-span-1 flex sm:flex-col items-center sm:items-start gap-2 sm:gap-1 justify-center border-t sm:border-t-0 sm:border-l border-hairline p-3 sm:pl-5 text-ink hover:bg-surface">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <score.currentLevel.IconComponent className="size-5 text-signal shrink-0" /> {score.currentLevel.title}
              </span>
              <span className="text-xs text-ink-dim">{score.points.toLocaleString("en-US")} points <span aria-hidden="true">↗</span></span>
            </button>
          </div>
        </header>
        {showLevel && <FounderLevelBreakdownModal scoreInfo={score} founderName={founder.name} onClose={() => setShowLevel(false)}
          isSelf={!!onExitPreview || getStoredSession()?.handle?.replace(/^@/, "") === founder.username} />}
        <section className="mt-8">
          <div className="flex flex-wrap gap-x-4 gap-y-2 items-baseline justify-between mb-4">
            <h2 className="text-ink font-semibold text-xl tracking-tight">Product launches</h2>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {Array.from(categories).map(([slug, name]) => (
                <Link key={slug} href={`/category/${slug}`} className="text-[13px] text-ink-dim hover:text-signal hover:underline">{name}</Link>
              ))}
            </div>
          </div>
          {products.length === 0 && <p className="text-sm text-ink-dim">Your launches will appear here once published.</p>}
          <ol className="ml-1.5 border-l border-hairline pl-5 sm:pl-7 space-y-6">
            {products.map((p, i) => (
              <li key={p.slug} className="relative">
                <div className="flex items-center gap-2 mb-2.5">
                  <span aria-hidden="true" className={`absolute -left-[25px] sm:-left-[33px] size-[9px] rounded-full ring-4 ring-void ${i === 0 ? "bg-signal" : "bg-ink-faint"}`} />
                  <time dateTime={p.launchedAt} className="text-[12px] font-mono text-ink-dim">{date(p.launchedAt, true)}</time>
                  {i === 0 && products.length > 1 && <span className="text-xs font-medium text-signal">Latest launch</span>}
                </div>
                <Link href={`/product/${p.slug}`} className="group flex items-start gap-3 sm:gap-4 bg-card rounded-card p-3.5 sm:p-5 border border-hairline hover:border-signal/50 transition-colors">
                  <div className="grid place-items-center shrink-0 size-11 sm:size-14 bg-surface border border-hairline rounded-xl overflow-hidden">
                    <FounderAvatar src={p.logoUrl} name={p.name} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-ink text-base sm:text-lg group-hover:text-signal">{p.name}</h3>
                    <p className="text-sm leading-relaxed text-ink-dim mt-0.5">{p.tagline}</p>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-2.5 text-xs text-ink-dim">
                      {p.category && <span>{p.category.name}</span>}
                      <span>{p.commentCount} {p.commentCount === 1 ? "comment" : "comments"}</span>
                      {p.revenue && <span className="text-verified">{p.revenue}</span>}
                      {p.awards.map(label => <span key={label} className="font-medium text-signal">{label}</span>)}
                    </div>
                  </div>
                  <span className="flex flex-col gap-0.5 items-center px-2.5 py-2 min-w-10 border border-hairline rounded-xl text-ink font-mono text-xs font-semibold">
                    <svg aria-hidden="true" width="14" height="12" viewBox="0 0 14 12"><path fill="currentColor" d="M7 1 13 10H1Z" /></svg>
                    {p.votes}<span className="sr-only"> upvotes</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
        {founder.chart && <div className="mt-8"><VerifiedRevenueChart {...founder.chart} /></div>}
      </article>
      {suggestedFounders.length > 0 && <section aria-labelledby="other-founders" className="pt-2">
        <div className="flex items-baseline justify-between gap-2 mb-4">
          <h2 id="other-founders" className="text-xl font-semibold text-ink tracking-tight">More founders</h2>
          <Link href="/founders" className="text-sm font-medium text-signal hover:underline">View all →</Link>
        </div>
        <ul className="grid sm:grid-cols-2 gap-3 sm:gap-4">
          {suggestedFounders.map(({ username, name, image, featuredProduct: product }) => (
            <li key={username} className="min-w-0">
              <Link href={`/founder/${encodeURIComponent(username)}`} className="group relative block rounded-2xl border border-hairline bg-card shadow-card overflow-hidden p-4 sm:p-5 hover:border-signal/50 hover:shadow-lift transition-all">
                <span className="absolute right-0 top-0 h-24 w-28 text-signal opacity-15 group-hover:opacity-30 transition-opacity" aria-hidden="true"
                  style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1.5px)", backgroundSize: "8px 8px", maskImage: "radial-gradient(ellipse at top right, black 10%, transparent 73%)" }} />
                <div className="flex items-center gap-3">
                  <div className="size-14 shrink-0 grid place-items-center rounded-full overflow-hidden bg-signal-dim ring-1 ring-hairline">
                    <FounderAvatar name={name} src={image} fallbackClassName="font-display font-black text-signal text-xl" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold tracking-tight text-ink group-hover:text-signal truncate">{name}</h3>
                    <p className="text-[13px] text-ink-dim truncate">@{username}</p>
                  </div>
                  <span aria-hidden="true" className="text-ink-dim group-hover:text-signal text-xl group-hover:-translate-y-0.5 transition-transform">↗</span>
                </div>
                {product && <div className="flex items-center mt-4 gap-2.5 rounded-xl px-3 py-2.5 bg-surface/70">
                  <span className="shrink-0 bg-card border border-hairline rounded-lg size-8 grid place-items-center overflow-hidden">
                    <FounderAvatar src={product.logoUrl} name={product.name} fallbackClassName="text-[11px] font-semibold text-ink-dim" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-ink font-medium">{product.name}</p>
                    {product.category && <p className="truncate text-xs text-ink-dim">{product.category.name}</p>}
                  </div>
                </div>}
              </Link>
            </li>
          ))}
        </ul>
      </section>}
      <PrimaryCTA variant="founder" />
    </div>
  );
}

export default function FounderClientView(props: Props) {
  return <MainLayoutShell><FounderProfileContent {...props} /></MainLayoutShell>;
}
