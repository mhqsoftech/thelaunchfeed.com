import type { Metadata } from "next";
import Link from "next/link";
import MainLayoutShell from "@/app/MainLayoutShell";
import { Card, Crumbs, H2 } from "@/components/seo/LandingParts";
import NewsletterForm from "@/components/newsletter/NewsletterForm";
import { prisma } from "@/lib/db";
import { NEWSLETTER_MESSAGES, isNewsletterStatus } from "@/lib/newsletter-messages";
import { getPreviousWeeklyCycleRange } from "@/lib/schedule";

const PATH = "/newsletter";
const TITLE = "Weekly Newsletter: the Top Launches | The Launch Feed";
const DESCRIPTION = "The most upvoted software and AI launches of the week, in one email every Monday. Free, and one click to unsubscribe.";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { confirm, leave, status } = await searchParams;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: PATH },
    openGraph: { title: TITLE, description: DESCRIPTION, url: PATH, type: "website", siteName: "The Launch Feed" },
    ...((confirm || leave || status) && { robots: { index: false, follow: false } }),
  };
}

async function lastWeek() {
  try {
    return await prisma.rankSnapshot.findMany({
      where: {
        period: "WEEKLY",
        periodKey: getPreviousWeeklyCycleRange().key,
        product: { status: "LIVE", owner: { isSeed: false } },
      },
      orderBy: { rank: "asc" },
      take: 5,
      select: { rank: true, voteCount: true, product: { select: { slug: true, name: true, tagline: true } } },
    });
  } catch {
    return [];
  }
}

export default async function NewsletterPage({ searchParams }: Props) {
  const params = await searchParams;
  const confirm = one(params.confirm);
  const leave = one(params.leave);
  const answering = confirm ? "confirm" : leave ? "leave" : null;
  const status = one(params.status);
  const message = isNewsletterStatus(status) ? NEWSLETTER_MESSAGES[status] : null;
  const finished = status === "sent" || status === "confirmed" || status === "left";
  const launches = answering ? [] : await lastWeek();

  return (
    <MainLayoutShell rails={false}>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 text-ink sm:px-6 sm:py-10">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Newsletter" }]} />
        <Card>
          <h1 className="font-display text-[30px] font-black uppercase leading-[1.02] tracking-wide sm:text-[44px]">
            {answering === "confirm" ? "Confirm your subscription" : answering === "leave" ? "Leave the newsletter?" : "The week in launches"}
          </h1>
          {answering ? (
            // A click is needed because mail scanners open every link they see.
            <form action="/api/newsletter/answer" method="post" className="mt-6">
              <input type="hidden" name="kind" value={answering} />
              <input type="hidden" name="token" value={confirm || leave} />
              <button type="submit" className="h-11 cursor-pointer rounded-full bg-signal px-6 text-sm font-semibold text-on-signal hover:brightness-110">
                {answering === "confirm" ? "Confirm subscription" : "Unsubscribe"}
              </button>
            </form>
          ) : (
            <>
              <p className="mb-6 mt-4 max-w-xl text-[15px] leading-relaxed text-ink-dim">
                The most upvoted software and AI launches of the week, in one email every Monday.
              </p>
              {message && <p role="status" className="mb-5 text-base font-medium text-ink">{message}</p>}
              {!finished && <NewsletterForm source="newsletter-page" />}
            </>
          )}
        </Card>
        {launches.length > 0 && (
          <Card labelledBy="last-week">
            <H2 id="last-week">Last week&apos;s top launches</H2>
            <ol className="mt-4 divide-y divide-hairline">
              {launches.map((l) => (
                <li key={l.product.slug} className="flex items-baseline gap-4 py-3">
                  <span className="w-5 shrink-0 font-display text-xl font-black text-signal">{l.rank}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/product/${l.product.slug}`} className="font-semibold hover:text-signal">{l.product.name}</Link>
                    <p className="text-sm text-ink-dim">{l.product.tagline}</p>
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-ink-dim">{l.voteCount} {l.voteCount === 1 ? "upvote" : "upvotes"}</span>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </MainLayoutShell>
  );
}
