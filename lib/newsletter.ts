import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { emit } from "@/lib/jobs/queue";
import { ensureGrowthTables } from "@/lib/jobs/schema";
import type { JobEvents } from "@/lib/jobs/events";
import { NEWSLETTER_TOP } from "@/lib/seo/facts";

export type SignupStatus = "sent" | "invalid" | "disposable" | "busy" | "failed";

const APP_URL = () => (process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").replace(/\/+$/, "");
const HOUR_MS = 60 * 60_000;
/** One confirmation per address per hour, and a ceiling for the whole form, so
 *  it can't be used to flood somebody's inbox. */
const MAX_CONFIRMATIONS_PER_HOUR = 60;

const links = (token: string) => ({
  confirmUrl: `/newsletter?confirm=${token}`,
  unsubscribeUrl: `/newsletter?leave=${token}`,
  oneClickUrl: `${APP_URL()}/api/newsletter/unsubscribe?token=${token}`,
});

/** Records the request and emails a confirmation link. The caller answers the
 *  same way whatever happens here, so the form never reveals who subscribes. */
export async function requestSubscription(rawEmail: string, source: string): Promise<"sent" | "unchanged" | "busy"> {
  await ensureGrowthTables();
  const email = rawEmail.trim().toLowerCase();
  const hourAgo = new Date(Date.now() - HOUR_MS);
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email } });
  if (existing?.status === "ACTIVE") return "unchanged";
  if (existing && existing.requestedAt > hourAgo) return "unchanged";
  if ((await prisma.newsletterSubscriber.count({ where: { requestedAt: { gt: hourAgo } } })) >= MAX_CONFIRMATIONS_PER_HOUR) {
    return "busy";
  }

  const token = randomBytes(24).toString("base64url");
  const pending = { token, source, status: "PENDING", requestedAt: new Date() };
  await prisma.newsletterSubscriber.upsert({ where: { email }, create: { email, ...pending }, update: pending });
  await emit("email.send.requested", {
    templateId: "newsletter-confirm",
    to: email,
    trigger: "on-newsletter-signup",
    vars: { confirmUrl: links(token).confirmUrl },
  });
  return "sent";
}

export async function confirmSubscription(token: string): Promise<boolean> {
  await ensureGrowthTables();
  const { count } = await prisma.newsletterSubscriber.updateMany({
    where: { token, status: { in: ["PENDING", "ACTIVE"] } },
    data: { status: "ACTIVE", confirmedAt: new Date() },
  });
  return count > 0;
}

export async function cancelSubscription(token: string): Promise<boolean> {
  await ensureGrowthTables();
  const { count } = await prisma.newsletterSubscriber.updateMany({
    where: { token },
    data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() },
  });
  return count > 0;
}

/** Queues last week's recap once per confirmed subscriber. Safe to run again:
 *  each email has its own dedupe key. */
export async function queueWeeklyNewsletter({ periodKey, weekStart, launches }: JobEvents["newsletter.weekly"]) {
  await ensureGrowthTables();
  const winners = await prisma.rankSnapshot.findMany({
    where: { period: "WEEKLY", periodKey, product: { status: "LIVE", owner: { isSeed: false } } },
    orderBy: { rank: "asc" },
    take: NEWSLETTER_TOP,
    select: { voteCount: true, product: { select: { name: true, tagline: true, slug: true } } },
  });
  if (winners.length === 0) return { skipped: true, reason: "no-launches" };

  const digestItems = winners.map((w) => ({ name: w.product.name, tagline: w.product.tagline, votes: w.voteCount, slug: w.product.slug }));
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, email: true, token: true },
  });
  let queued = 0;
  for (let i = 0; i < subscribers.length; i += 500) {
    const { count } = await prisma.jobQueue.createMany({
      data: subscribers.slice(i, i + 500).map((s) => {
        const { unsubscribeUrl, oneClickUrl } = links(s.token);
        return {
          name: "email.send.requested",
          payload: {
            templateId: "weekly-digest",
            to: s.email,
            trigger: "weekly-cron",
            vars: { digestItems, launchCount: launches, ctaUrl: `/?week=${weekStart}`, unsubscribeUrl, oneClickUrl },
          },
          // Behind sign-up, launch and winner emails.
          priority: 5,
          dedupeKey: `newsletter:${periodKey}:${s.id}`,
        };
      }),
      skipDuplicates: true,
    });
    queued += count;
  }
  return { queued };
}
