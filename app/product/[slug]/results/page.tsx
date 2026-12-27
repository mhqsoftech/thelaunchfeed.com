import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Crumbs, LaunchCta } from "@/components/seo/LandingParts";
import { getLaunchResults } from "@/lib/queries/launch-results";
import { SITE_URL } from "@/lib/seo/schema";
import { ProductLogo } from "../ProductClientView";
import { ResultsShare, VisitorsToggle } from "./ResultsClient";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

const load = async (params: Props["params"]) => getLaunchResults(decodeURIComponent((await params).slug).trim());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(params);
  if (!r) return { title: "Launch not found | The Launch Feed", robots: { index: false, follow: false } };
  const title = `${r.product.name}: launch results | The Launch Feed`;
  const url = `${SITE_URL}/product/${r.product.slug}/results`;
  return {
    title,
    description: r.shareText,
    // Made for sharing. Search engines should send people to the product page.
    robots: { index: false, follow: true },
    openGraph: { type: "website", url, title, description: r.shareText, siteName: "The Launch Feed" },
    twitter: { card: "summary_large_image", title, description: r.shareText, creator: "@thelaunchfeed" },
  };
}

export default async function LaunchResultsPage({ params }: Props) {
  const r = await load(params);
  if (!r) notFound();
  const { product: p } = r;
  const url = `${SITE_URL}/product/${p.slug}/results`;
  const count = (n: number) => n.toLocaleString("en-US");
  const stats = [
    { label: r.closed && r.rank ? "upvotes at the close" : "upvotes so far", value: count(r.votes) },
    { label: r.closed ? "launches that week" : "launches this week", value: count(r.launches) },
    ...(r.visitors !== null ? [{ label: "visitors sent, last 30 days", value: count(r.visitors) }] : []),
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 text-ink">
      <Crumbs trail={[{ name: "Home", href: "/" }, { name: p.name, href: `/product/${p.slug}` }, { name: "Launch results" }]} />
      <Card>
        <div className="flex items-center gap-4">
          <span className="size-16 shrink-0 overflow-hidden rounded-2xl border border-hairline bg-surface text-2xl">
            <ProductLogo src={p.logoUrl} name={p.name} priority />
          </span>
          <div className="min-w-0">
            <Link href={`/product/${p.slug}`} className="text-lg font-semibold hover:text-signal">{p.name}</Link>
            <p className="text-sm text-ink-dim">{p.tagline}</p>
          </div>
        </div>
        <h1 className="mt-8 font-display text-[36px] font-black uppercase leading-none tracking-wide sm:text-[56px]">{r.headline}</h1>
        <p className="mt-3 text-[15px] text-ink-dim">
          Launched in{" "}
          <Link href={r.weekHref} className="underline decoration-hairline underline-offset-4 hover:text-signal">{r.weekLabel}</Link>.
          {!r.closed && " The final rank is set when the week closes on Monday."}
        </p>
        <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-ink-dim">{s.label}</dt>
              <dd className="font-display text-4xl font-black leading-none tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
        <ResultsShare text={r.shareText} url={url} />
      </Card>
      <VisitorsToggle productId={p.id} ownerId={p.ownerId} shared={r.shareVisitors} />
      <Card>
        <p className="font-semibold">Launching something of your own?</p>
        <LaunchCta secondary={{ href: "/leaderboard/weekly", label: "See the weekly board" }} />
      </Card>
    </div>
  );
}
