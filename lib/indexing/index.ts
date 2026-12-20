/**
 * Web Search Indexing Engine for The Launch Feed
 *
 * Notifies participating search engines through IndexNow and tracks those
 * notifications in WebIndexingLog. Google Search discovers pages through the
 * sitemap and standard crawling.
 */

import { prisma } from "@/lib/db";
import { submitToIndexNow, type IndexNowResult } from "./indexnow";

export type IndexingNotificationType = "URL_UPDATED" | "URL_DELETED";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com")
  .replace(/^http:\/\/localhost(:\d+)?/, "https://thelaunchfeed.com")
  .replace(/\/+$/, "");

/**
 * Normalizes a URL to full absolute production URL
 */
export function normalizeUrl(pathOrUrl: string): string {
  let trimmed = pathOrUrl.trim();
  if (trimmed.startsWith("http://localhost")) {
    trimmed = trimmed.replace(/^http:\/\/localhost(:\d+)?/, "https://thelaunchfeed.com");
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${APP_URL}${cleanPath}`;
}

export interface SubmitUrlOptions {
  type?: IndexingNotificationType;
}

export interface SubmissionResultSummary {
  url: string;
  indexnow?: IndexNowResult;
}

/**
 * Submits a single URL through IndexNow.
 */
export async function submitUrl(
  rawUrl: string,
  options: SubmitUrlOptions = {}
): Promise<SubmissionResultSummary> {
  const url = normalizeUrl(rawUrl);
  const type = options.type || "URL_UPDATED";

  const summary: SubmissionResultSummary = { url };

  const inResult = await submitToIndexNow(url);
  summary.indexnow = inResult;

  try {
    if (prisma?.webIndexingLog?.create) {
      await prisma.webIndexingLog.create({
        data: {
          url,
          engine: "INDEXNOW",
          type,
          status: inResult.success ? "SUCCESS" : "FAILED",
          httpStatus: inResult.httpStatus,
          responseBody: inResult.responseBody ? JSON.stringify(inResult.responseBody).slice(0, 4000) : null,
          errorMessage: inResult.errorMessage || null,
        },
      });
    }
  } catch (logErr) {
    console.warn("[web-indexing] Log create warning:", logErr);
  }

  return summary;
}

/**
 * Submits a batch of URLs to IndexNow.
 */
export async function submitBatch(
  rawUrls: string[],
  options: SubmitUrlOptions = {}
): Promise<{
  total: number;
  indexNowSubmitted: number;
  results: SubmissionResultSummary[];
}> {
  const uniqueUrls = Array.from(new Set(rawUrls.map(normalizeUrl)));
  const results: SubmissionResultSummary[] = [];
  let indexNowSubmitted = 0;

  const logsToPersist: Array<{
    url: string;
    engine: string;
    type: string;
    status: string;
    httpStatus?: number | null;
    responseBody?: string | null;
    errorMessage?: string | null;
  }> = [];

  // IndexNow accepts the URL batch in one request.
  const inBatchResult = await submitToIndexNow(uniqueUrls);
  if (inBatchResult.success) indexNowSubmitted = uniqueUrls.length;
  for (const url of uniqueUrls) {
    results.push({ url, indexnow: inBatchResult });
    logsToPersist.push({
      url,
      engine: "INDEXNOW",
      type: options.type || "URL_UPDATED",
      status: inBatchResult.success ? "SUCCESS" : "FAILED",
      httpStatus: inBatchResult.httpStatus,
      responseBody: inBatchResult.responseBody ? JSON.stringify(inBatchResult.responseBody).slice(0, 4000) : null,
      errorMessage: inBatchResult.errorMessage || null,
    });
  }

  // Persist all accumulated logs in a single batch insert
  if (logsToPersist.length > 0 && prisma?.webIndexingLog?.createMany) {
    try {
      await prisma.webIndexingLog.createMany({
        data: logsToPersist,
      });
    } catch (dbErr) {
      console.warn("[web-indexing] Bulk log insert warning:", dbErr);
    }
  }

  return {
    total: uniqueUrls.length,
    indexNowSubmitted,
    results,
  };
}

/* ───────────────────────── automatic sync: settings, planning, runs ─────────────────────────
 *
 * Automatic sources (the 6-hourly cron, POST /api/indexing/sync with a token,
 * and the on-launch trigger) go through runIndexingSync / isIndexingPaused:
 *   • a Pause switch stops all of them (manual admin buttons still work);
 *   • only due URLs are sent: never successfully submitted to that engine,
 *     or (optionally) last sent more than `resubmitDays` ago. Product
 *     `updatedAt` can't mean "content changed" here: votes and the 5-minute
 *     rank sync touch it constantly, which is why the old "latest updated"
 *     list re-sent the same pages every day;
 *   • Google discovery is handled through the sitemap; IndexNow handles
 *     notifications to participating search engines.
 * Settings live in AppSetting["web_indexing_config"], so no schema change.
 */

const CONFIG_KEY = "web_indexing_config";
const INDEXNOW_MAX_PER_RUN = 500;

export type IndexingEngine = "INDEXNOW";

export interface IndexingRunSummary {
  at: string;
  source: "schedule" | "endpoint" | "manual";
  paused: boolean;
  due: { indexNow: number };
  indexNowSubmitted: number;
}

export interface IndexingConfig {
  paused: boolean;
  /** Re-send a page this many days after its last successful submission; 0 = never. */
  resubmitDays: number;
  lastRun: IndexingRunSummary | null;
}

const DEFAULT_CONFIG: IndexingConfig = { paused: false, resubmitDays: 0, lastRun: null };

export async function getIndexingConfig(): Promise<IndexingConfig> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: CONFIG_KEY } });
    const v = (row?.value ?? {}) as Partial<IndexingConfig>;
    return {
      paused: v.paused === true,
      resubmitDays: Number.isFinite(v.resubmitDays) ? Math.max(0, Math.floor(v.resubmitDays as number)) : 0,
      lastRun: (v.lastRun as IndexingRunSummary) ?? null,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function updateIndexingConfig(patch: Partial<IndexingConfig>): Promise<IndexingConfig> {
  const next = { ...(await getIndexingConfig()), ...patch };
  await prisma.appSetting.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, value: next as object },
    update: { value: next as object },
  });
  return next;
}

export async function isIndexingPaused(): Promise<boolean> {
  return (await getIndexingConfig()).paused;
}

const urlKey = (u: string) => normalizeUrl(u).replace(/\/+$/, "").toLowerCase();

/**
 * Every public page worth indexing: core pages, boards, categories, live
 * products, and founders who have at least one live product (empty profiles
 * are thin pages). Newest products first.
 */
export async function collectPlatformUrls(): Promise<string[]> {
  const staticPaths = [
    "/",
    "/leaderboard/weekly",
    "/leaderboard/monthly",
    "/leaderboard/yearly",
    "/leaderboard/all-time",
    "/categories",
    "/founders",
    "/badges",
    "/submit",
    "/launch-guide",
    "/product-hunt-alternative",
    "/pricing",
    "/cited-by-ai",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
  ];
  const [categories, products, founders] = await Promise.all([
    prisma.category.findMany({
      where: { products: { some: { status: "LIVE", launchedAt: { lte: new Date() } } } },
      select: { slug: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.findMany({
      where: { status: "LIVE", launchedAt: { lte: new Date() } },
      select: { slug: true },
      orderBy: { launchedAt: "desc" },
    }),
    prisma.user.findMany({
      where: { isProfilePublic: true, username: { not: "" }, products: { some: { status: "LIVE", launchedAt: { lte: new Date() } } } },
      select: { username: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const urls = [
    ...staticPaths.map((p) => `${APP_URL}${p}`),
    ...products.map((p) => `${APP_URL}/product/${encodeURIComponent(p.slug)}`),
    ...categories.map((c) => `${APP_URL}/category/${encodeURIComponent(c.slug)}`),
    ...founders.map((u) => `${APP_URL}/founder/${encodeURIComponent(u.username.replace(/^@/, "").trim())}`),
  ];
  return Array.from(new Set(urls));
}

/**
 * URLs due for one engine, in submission order: never successfully sent
 * first (in collection order), then the longest-ago re-sends.
 */
export async function planDueUrls(
  engine: IndexingEngine,
  candidates: string[],
  resubmitDays: number,
  now = new Date()
): Promise<string[]> {
  const sent = await prisma.webIndexingLog.groupBy({
    by: ["url", "status"],
    where: { engine },
    _max: { submittedAt: true },
  });
  const lastSent = new Map<string, { at: number; status: string }>();
  for (const s of sent) {
    const t = s._max.submittedAt?.getTime() ?? 0;
    const k = urlKey(s.url);
    if (t > (lastSent.get(k)?.at ?? 0)) lastSent.set(k, { at: t, status: s.status });
  }
  const cutoff = resubmitDays > 0 ? now.getTime() - resubmitDays * 86_400_000 : -Infinity;
  const fresh: string[] = [];
  const stale: Array<{ url: string; at: number }> = [];
  for (const url of candidates) {
    const last = lastSent.get(urlKey(url));
    if (!last || last.status !== "SUCCESS") fresh.push(url);
    else if (last.at < cutoff) stale.push({ url, at: last.at });
  }
  stale.sort((a, b) => a.at - b.at);
  return [...fresh, ...stale.map((s) => s.url)];
}

/** How many URLs each engine would get on the next run. */
export async function countDueUrls() {
  const config = await getIndexingConfig();
  const candidates = await collectPlatformUrls();
  const indexNow = await planDueUrls("INDEXNOW", candidates, config.resubmitDays);
  return { total: candidates.length, indexNow: indexNow.length };
}

/**
 * One sync pass. Automatic sources pass respectPause; the admin's own
 * "Sync now" button does not (it is an explicit request), but it still only
 * sends due URLs.
 */
export async function runIndexingSync({
  source,
  respectPause,
}: {
  source: IndexingRunSummary["source"];
  respectPause: boolean;
}): Promise<IndexingRunSummary> {
  const config = await getIndexingConfig();
  const at = new Date().toISOString();
  if (respectPause && config.paused) {
    return {
      at,
      source,
      paused: true,
      due: { indexNow: 0 },
      indexNowSubmitted: 0,
    };
  }

  const candidates = await collectPlatformUrls();
  const indexNowDue = await planDueUrls("INDEXNOW", candidates, config.resubmitDays);
  const indexNowNow = indexNowDue.slice(0, INDEXNOW_MAX_PER_RUN);

  const n = indexNowNow.length ? await submitBatch(indexNowNow, { type: "URL_UPDATED" }) : null;

  const summary: IndexingRunSummary = {
    at,
    source,
    paused: false,
    due: { indexNow: indexNowDue.length },
    indexNowSubmitted: n?.indexNowSubmitted ?? 0,
  };
  // Re-read so a Pause clicked during the run isn't overwritten.
  await updateIndexingConfig({ lastRun: summary }).catch((e) => console.warn("[web-indexing] lastRun save failed:", e));
  return summary;
}
