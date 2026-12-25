"use client";

import { withLaunchTime } from "@/components/ui/withLaunchTime";
import dynamic from "next/dynamic";
import { useState, useEffect, useCallback, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, getWeek } from "date-fns";
import MainLayoutShell from "@/app/MainLayoutShell";
import { slugify, getStoredSession } from "@/app/data";
import { toggleVote } from "@/app/actions/interactions";
import { trackAnalyticsEvent } from "@/app/lib/analytics";
import type { BoardRow } from "@/app/api/board/route";
import { BookmarkButton } from "@/components/ui/BookmarkButton";
import type { LiveTopProductItem } from "@/components/home/HomeEditorialSection";
import { NextLaunchCountdown } from "@/components/ui/NextLaunchCountdown";
import { AskAiLinks } from "@/components/home/AskAiLinks";
import { WeekRail } from "@/components/home/WeekRail";
import { getDailyCycleRange } from "@/lib/schedule";
import type { WeekTab } from "@/lib/queries/board";

const HomeEditorialSection = dynamic(
  () => import("@/components/home/HomeEditorialSection").then((module) => module.HomeEditorialSection),
  {
    loading: () => <div aria-hidden className="mt-10 h-72 rounded-2xl border border-hairline bg-card animate-pulse" />,
  },
);
import {
  isProductUpvoted,
  optimisticToggle,
  readSessionFromCache,
  writeSessionToCache,
} from "@/components/ui/interaction-cache";

export type FeedTab = "daily" | "weekly" | "monthly" | "yearly" | "alltime";

/** Every board has its own crawlable URL (see app/leaderboard/[period]).
 *  Daily rankings are retired, so "daily" is no longer a visible tab; the
 *  home page ("/") shows this week's board as one flat list. */
export const TAB_PATHS: Record<FeedTab, string> = {
  daily: "/",
  weekly: "/leaderboard/weekly",
  monthly: "/leaderboard/monthly",
  yearly: "/leaderboard/yearly",
  alltime: "/leaderboard/all-time",
};

const TABS: FeedTab[] = ["weekly", "monthly", "yearly", "alltime"];

function UpvoteButton({ productId, voteCount, emphasis = false }: { productId: string; voteCount: number; emphasis?: boolean }) {
  const router = useRouter();
  const [voted, setVoted] = useState(false);
  const [currentVotes, setCurrentVotes] = useState(voteCount);
  // Plays the vote "launch" (arrow, ring, count roll) for one beat.
  const [launch, setLaunch] = useState(false);
  // Why the server refused the vote, e.g. an unverified email.
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setVoted(isProductUpvoted(productId));
    setCurrentVotes(voteCount);
  }, [productId, voteCount]);

  const handleUpvote = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const session = getStoredSession();
    if (!session) {
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    const optimistic = optimisticToggle(productId, "upvotedProductIds");
    setVoted(optimistic);
    setCurrentVotes((prev) => (optimistic ? prev + 1 : prev - 1));
    if (optimistic) {
      setLaunch(true);
      setTimeout(() => setLaunch(false), 650);
    }
    try {
      const res = await toggleVote(productId);
      if (res.error !== undefined) {
        setNotice(res.error);
        throw new Error(res.error);
      }
      setNotice(null);
      setVoted(res.voted);
      setCurrentVotes(res.voteCount);
      trackAnalyticsEvent("product_interaction", {
        interaction_type: "vote",
        item_id: productId,
        active: res.voted,
        surface: "leaderboard",
      });
      const s = readSessionFromCache() || {};
      const list = (s.upvotedProductIds ?? []).filter((x: string) => x !== productId);
      if (res.voted) list.push(productId);
      writeSessionToCache({ ...s, upvotedProductIds: list });
    } catch (err) {
      optimisticToggle(productId, "upvotedProductIds");
      setVoted(!optimistic);
      setCurrentVotes((prev) => (optimistic ? prev - 1 : prev + 1));
      console.error("[vote] failed:", err);
    }
  };

  return (
    <div className="relative z-10 shrink-0">
      <button
        type="button"
        onClick={handleUpvote}
        aria-pressed={voted}
        aria-label={`${voted ? "Remove upvote" : "Upvote"} (${currentVotes} votes)`}
        data-launch={launch || undefined}
        className={`tlf-upvote relative w-14 h-14 sm:w-16 sm:h-16 flex flex-col items-center justify-center gap-0.5 rounded-xl border transition-[background-color,border-color,color,transform,box-shadow] duration-200 active:scale-95 ${
          voted
            ? "border-signal bg-signal text-white shadow-[0_8px_20px_-10px_var(--color-signal)]"
            : emphasis
            ? "border-signal/40 bg-signal-dim text-signal hover:border-signal hover:shadow-[0_6px_16px_-10px_var(--color-signal)]"
            : "border-hairline bg-card text-ink hover:border-signal hover:bg-signal-dim hover:text-signal hover:shadow-[0_6px_16px_-10px_var(--color-signal)]"
        }`}
      >
        <span className="tlf-upvote-icon w-3.5 h-3.5" aria-hidden="true">
          <svg className="tlf-upvote-trail w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinejoin="round" d="M12 5.5 20 18H4z" />
          </svg>
          <svg className="tlf-upvote-arrow w-3.5 h-3.5" viewBox="0 0 24 24" fill={voted ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinejoin="round" d="M12 5.5 20 18H4z" />
          </svg>
        </span>
        <span key={currentVotes} className="tlf-upvote-count text-[13px] font-mono font-bold leading-none tabular-nums">
          {currentVotes}
        </span>
      </button>
      {notice && (
        <p
          role="status"
          className="absolute right-0 top-full z-20 mt-1 w-52 rounded-lg border border-hairline bg-card p-2 text-xs text-ink shadow-md"
        >
          {notice}
        </p>
      )}
    </div>
  );
}

function ProductLogo({ src, name, size = 56, eager = false }: { src?: string | null; name: string; size?: number; eager?: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const [loadedSrc, setLoadedSrc] = useState<string>();
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-xl border border-hairline bg-surface flex items-center justify-center font-sans text-sm font-semibold text-signal"
      style={{ width: size, height: size }}
    >
      <span aria-hidden className="absolute inset-0 grid place-items-center">{name.substring(0, 1).toUpperCase()}</span>
      {src && failedSrc !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          decoding="async"
          className={`absolute inset-0 w-full h-full object-cover ${loadedSrc === src ? "opacity-100" : "opacity-0"}`}
          ref={img => { if (img?.complete && img.naturalWidth) setLoadedSrc(src); }}
          onLoad={() => setLoadedSrc(src)} onError={() => setFailedSrc(src)}
        />
      ) : null}
    </div>
  );
}

const RANK_LABEL: Record<FeedTab, string> = {
  daily: "today",
  weekly: "this week",
  monthly: "this month",
  yearly: String(new Date().getFullYear()),
  alltime: "all-time",
};

function ProductRow({
  prod,
  rank,
  tab,
  categoryHref,
  rankLabel,
}: {
  prod: BoardRow;
  rank: number;
  tab: FeedTab;
  categoryHref: string;
  /** Overrides the podium chip's period, e.g. "of the week" for a past week. */
  rankLabel?: string;
}) {
  const podium = rank <= 3;
  const href = `/product/${prod.slug || slugify(prod.name)}`;
  const launched = prod.launchedAt
    ? new Date(`${prod.launchedAt}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : null;
  return (
    <li
      className={`group relative flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl border transition-[transform,box-shadow,border-color,background-color] hover:-translate-y-px hover:shadow-[var(--shadow-lift)] motion-reduce:hover:translate-y-0 ${
        rank === 1 ? "border-signal/35 bg-gradient-to-br from-card via-card to-signal-dim/40 shadow-card" : podium ? "border-hairline bg-card hover:border-signal/35" : "border-hairline/80 bg-card/75 hover:border-ink-faint"
      }`}
    >
      {rank === 1 && <span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-signal/65 to-transparent" aria-hidden />}
      <div className="relative shrink-0">
        <ProductLogo src={prod.logoUrl} name={prod.name} size={48} eager={rank <= 3} />
        {podium && <span aria-label={`Rank ${rank}`} className={`absolute -top-2 -left-2 grid place-items-center size-6 rounded-full border-2 border-card font-mono text-[10px] font-bold tabular-nums ${rank === 1 ? "bg-signal text-on-signal" : "bg-surface text-ink-dim"}`}>{rank}</span>}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className={`text-[15px] sm:text-base font-semibold tracking-tight text-ink truncate ${rank === 1 ? "sm:text-lg" : ""}`}>
            <Link href={href} prefetch={false} className="after:absolute after:inset-0 after:rounded-2xl group-hover:text-signal transition-colors">
              {prod.name}
            </Link>
          </h3>
          {podium && (
            <span
              className={`hidden min-[440px]:inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-full text-[10px] font-semibold ${
                rank === 1 ? "bg-signal-dim text-signal" : "bg-surface text-ink-dim border border-hairline"
              }`}
            >
              {rank === 1 && <span aria-hidden>✦</span>}{rank === 1 ? "Top launch" : `#${rank} ${rankLabel ?? RANK_LABEL[tab]}`}
            </span>
          )}
        </div>
        <p className="mt-1 text-[13px] sm:text-sm leading-snug text-ink-dim line-clamp-2 sm:line-clamp-1">{prod.tagline}</p>
        <div className="mt-2 flex items-center gap-x-2 gap-y-1.5 flex-wrap text-xs text-ink-faint">
          <Link
            href={categoryHref}
            prefetch={false}
            className="relative z-10 inline-flex items-center min-h-6 px-2.5 rounded-full border border-hairline/80 bg-surface/80 text-ink-dim hover:text-signal hover:bg-signal-dim hover:border-signal/25 transition-colors"
          >
            {prod.category || "Tech"}
          </Link>
          <span className="max-w-[9rem] truncate">by {prod.makerName}</span>
          {launched && <><span aria-hidden className="text-hairline">·</span><time dateTime={prod.launchedAt}>{launched}</time></>}
          {prod.revenue && (
            <span className="relative z-10 px-2 py-0.5 rounded-full bg-verified/10 text-verified font-semibold">{prod.revenue}</span>
          )}
          <span className="relative z-10">
            <BookmarkButton productId={prod.id} />
          </span>
        </div>
      </div>

      <UpvoteButton productId={prod.id} voteCount={prod.votes ?? prod.voteCount ?? 0} emphasis={rank === 1} />
    </li>
  );
}

export type HomeFeedInitialData = {
  products: BoardRow[];
  totalCount: number;
  totalPages: number;
};

export default function HomeFeedClient({
  variant = "board",
  initialFeed,
  initialTab = "weekly",
  initialCategories,
  liveTopProducts,
  showEditorial = true,
  weekTabs = [],
  initialWeek = "",
}: {
  /** "home": one week's products as a flat ranked list with a week strip,
   *  no timeframe tabs or category groups. "board": a /leaderboard/[period] page. */
  variant?: "home" | "board";
  /** Home only: the weeks to offer, newest first, and the one preloaded. */
  weekTabs?: WeekTab[];
  initialWeek?: string;
  initialFeed?: HomeFeedInitialData;
  initialTab?: FeedTab;
  initialCategories?: { id?: string; slug: string; name: string; productCount: number }[];
  liveTopProducts?: LiveTopProductItem[];
  showEditorial?: boolean;
}) {
  const isHome = variant === "home";
  const [activeTab, setActiveTab] = useState<FeedTab>(initialTab);
  const [activeWeek, setActiveWeek] = useState(initialWeek);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [feedData, setFeedData] = useState<HomeFeedInitialData>(initialFeed ?? { products: [], totalCount: 0, totalPages: 1 });

  const tabCacheRef = useRef<Record<string, HomeFeedInitialData>>(
    initialFeed ? { [`${initialTab}_${isHome ? initialWeek : ""}_1`]: initialFeed } : {}
  );
  const boardRequest = useRef<AbortController | null>(null);
  const feedContainerRef = useRef<HTMLDivElement>(null);
  const [, startTransition] = useTransition();

  // The board's day (cycles at 6:00 AM IST) as a plain calendar date, so the
  // server (UTC) and every visitor's timezone render the same header text.
  const [cy, cm, cd] = getDailyCycleRange().key.split("-").map(Number);
  const now = new Date(cy, cm - 1, cd);
  const year = format(now, "yyyy");
  const subtitle: Record<FeedTab, string> = {
    daily: format(now, "EEEE, d MMMM yyyy"),
    weekly: `Week ${getWeek(now)}, ${year}`,
    monthly: format(now, "MMMM yyyy"),
    yearly: year,
    alltime: "Since launch",
  };
  const headline: Record<FeedTab, string> = {
    daily: "Today's top launches",
    weekly: "Best new products this week",
    monthly: "Best new products this month",
    yearly: `Best products of ${year}`,
    alltime: "All-time hall of fame",
  };
  const tabLabel: Record<FeedTab, string> = {
    daily: "Today",
    weekly: "Week",
    monthly: "Month",
    yearly: year,
    alltime: "All time",
  };

  const loadTabProducts = useCallback(async (tab: string, page: number, week = "") => {
    boardRequest.current?.abort();
    const cacheKey = `${tab}_${week}_${page}`;
    const cached = tabCacheRef.current[cacheKey];
    if (cached) {
      setFeedData(cached);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    boardRequest.current = controller;
    setLoading(true);
    try {
      const res = await fetch(`/api/board?tab=${tab}&page=${page}&limit=50${week ? `&week=${week}` : ""}`, { signal: controller.signal });
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      const next: HomeFeedInitialData = {
        products: data.products ?? [],
        totalCount: data.totalCount ?? 0,
        totalPages: data.totalPages ?? 1,
      };
      tabCacheRef.current[cacheKey] = next;
      setFeedData(next);
    } catch (err) {
      if (!controller.signal.aborted) console.error("Failed to fetch board tab products:", err);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTabProducts(activeTab, currentPage, isHome ? activeWeek : "");
    return () => boardRequest.current?.abort();
  }, [activeTab, activeWeek, currentPage, isHome, loadTabProducts]);
  // Legacy ?tab= links keep working on the leaderboard pages.
  useEffect(() => {
    if (isHome) return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam && (TABS as string[]).includes(tabParam) && tabParam !== initialTab) {
      setActiveTab(tabParam as FeedTab);
    }
  }, [initialTab, isHome]);

  // Browser back/forward between boards (or, on the home page, weeks).
  useEffect(() => {
    if (isHome) {
      const onWeekPop = () => {
        const param = new URLSearchParams(window.location.search).get("week");
        const tab = weekTabs.find((w) => w.start === param) ?? weekTabs.find((w) => w.current);
        if (tab) {
          setActiveWeek(tab.start);
          setCurrentPage(1);
        }
      };
      window.addEventListener("popstate", onWeekPop);
      return () => window.removeEventListener("popstate", onWeekPop);
    }
    const onPop = () => {
      const match = TABS.map((t) => [t, TAB_PATHS[t]] as const).find(([, p]) => p === window.location.pathname);
      if (match) {
        setActiveTab(match[0]);
        setCurrentPage(1);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isHome, weekTabs]);

  const weekHref = (w: WeekTab) => (w.current ? "/" : `/?week=${w.start}`);
  const handleWeekChange = (w: WeekTab, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let new-tab clicks through
    e.preventDefault();
    if (w.start === activeWeek) return;
    const cached = tabCacheRef.current[`weekly_${w.start}_1`];
    if (cached) {
      setFeedData(cached);
      setLoading(false);
    }
    startTransition(() => {
      setActiveWeek(w.start);
      setCurrentPage(1);
      window.history.pushState({}, "", weekHref(w));
    });
  };
  const selectedWeek = weekTabs.find((w) => w.start === activeWeek);
  const pastWeek = isHome && selectedWeek && !selectedWeek.current;

  const handleTabChange = (tab: FeedTab, e?: React.MouseEvent) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; // let new-tab clicks through
    e?.preventDefault();
    const cached = tabCacheRef.current[`${tab}__1`];
    if (cached) {
      setFeedData(cached);
      setLoading(false);
    }
    startTransition(() => {
      setActiveTab(tab);
      setCurrentPage(1);
      window.history.pushState({}, "", TAB_PATHS[tab]);
    });
  };

  const categoryHrefFor = (name: string) => {
    const matched = initialCategories?.find((c) => c.name.toLowerCase() === name.toLowerCase() || c.slug === slugify(name));
    return `/category/${matched?.slug || slugify(name || "tech")}`;
  };

  const products = feedData.products;
  const grouped = !isHome && (activeTab === "weekly" || activeTab === "monthly");
  const categoryGroups = (() => {
    if (!grouped) return [];
    const map = new Map<string, BoardRow[]>();
    products.forEach((p) => {
      const cat = p.category?.trim() || "General";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(p);
    });
    return Array.from(map.entries())
      .map(([name, prods]) => ({
        name,
        href: categoryHrefFor(name),
        total: prods.length,
        top: [...prods].sort((a, b) => (b.votes ?? b.voteCount ?? 0) - (a.votes ?? a.voteCount ?? 0)).slice(0, 5),
      }))
      .sort((a, b) => (b.top[0]?.votes ?? 0) - (a.top[0]?.votes ?? 0));
  })();

  return (
    <MainLayoutShell>
      <div className="space-y-6" ref={feedContainerRef}>
        {isHome ? (
          <header className="relative overflow-hidden rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card">
            <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/60 to-transparent" aria-hidden />
            {/* Body: what this board is (left) and two live figures (right). */}
            <div className="relative px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
              <div className="tlf-signal-grid absolute inset-0 pointer-events-none [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
              <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-8">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-signal">
                    <span className={`h-1.5 w-1.5 rounded-full bg-signal ${pastWeek ? "" : "tlf-live-dot"}`} aria-hidden />
                    {pastWeek ? "Weekly archive" : "Weekly board"}
                    {selectedWeek && <span className="text-ink-faint">· Wk {selectedWeek.week}</span>}
                  </p>
                  <h1 className="mt-2 font-display font-black uppercase tracking-wide text-[24px] sm:text-[30px] leading-[1.05] text-ink">
                    {!pastWeek
                      ? "Best new products this week"
                      : selectedWeek?.label === "Last week"
                      ? "Last week's best products"
                      : "Best products of the week"}
                  </h1>
                  <p className="mt-2 text-sm text-ink-dim">
                    {selectedWeek && (
                      <>
                        <span className="font-medium text-ink">
                          {selectedWeek.range}
                          {selectedWeek.range.includes(",") ? "" : `, ${selectedWeek.year}`}
                        </span>
                        <span className="mx-2 text-hairline" aria-hidden>
                          /
                        </span>
                      </>
                    )}
                    Ranked by community upvotes
                  </p>
                </div>

                <dl className="grid grid-cols-2 shrink-0 divide-x divide-hairline rounded-xl md:flex border border-hairline bg-void/70 backdrop-blur-sm">
                  <div className="px-4 py-2.5 sm:px-5">
                    <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">Next batch</dt>
                    <dd className="mt-1 text-lg font-semibold leading-none text-ink">
                      <NextLaunchCountdown variant="time" />
                    </dd>
                  </div>
                  <div className="px-4 py-2.5 sm:px-5">
                    <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">Launches</dt>
                    <dd className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-ink">
                      {selectedWeek?.count ?? feedData.totalCount}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Footer strip: proof that AI search cites us, and ask-AI shortcuts. */}
            <div className="relative flex flex-col gap-3 border-t border-hairline bg-surface/50 px-5 py-3 sm:px-7 lg:flex-row lg:items-center lg:justify-between">
              <Link href="/cited-by-ai" className="group inline-flex min-w-0 items-center gap-2.5 text-[13px] text-ink">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-signal text-white" aria-hidden>
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
                    <path d="M12 2c.4 3.9 1.6 6.5 3.4 8.1C17 11.7 19.4 12.6 22 13c-2.6.4-5 1.3-6.6 2.9C13.6 17.5 12.4 20.1 12 24c-.4-3.9-1.6-6.5-3.4-8.1C7 14.3 4.6 13.4 2 13c2.6-.4 5-1.3 6.6-2.9C10.4 8.5 11.6 5.9 12 2z" />
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="font-medium">Cited in Google&apos;s AI Overviews.</span>{" "}
                  <span className="inline-flex items-center gap-0.5 font-semibold text-signal">
                    See the proof
                    <span className="transition-transform group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0" aria-hidden>
                      &rarr;
                    </span>
                  </span>
                </span>
              </Link>
              <AskAiLinks size="sm" className="lg:flex-nowrap" />
            </div>
          </header>
        ) : (
          <header className="relative overflow-hidden rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card px-5 py-5 sm:px-7 sm:py-6">
            <div className="tlf-signal-grid absolute inset-0 pointer-events-none" aria-hidden />
            {/* Two rows, each balanced: what the board is (left) with when the
                next batch lands (right); then a toolbar with the timeframe
                switch (left) and the ask-AI links (right). */}
            <div className="relative grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-10 lg:items-start">
              <div className="min-w-0">
                <h1 className="font-display font-black uppercase tracking-wide text-[26px] sm:text-[34px] leading-[1.05] text-ink">
                  {headline[activeTab]}
                </h1>
                <p className="mt-2 text-sm font-medium text-ink">{subtitle[activeTab]}</p>
                <p className="mt-1 text-sm text-ink-dim max-w-xl">
                  {activeTab === "daily"
                    ? withLaunchTime("New software, SaaS and AI products go live every day at 6:00 AM IST. Upvote the ones you'd actually use.", { showIst: true })
                    : activeTab === "alltime"
                    ? "The most upvoted products ever launched on The Launch Feed."
                    : isHome
                    ? "This week's new software, SaaS and AI products, ranked by community upvotes. Upvote the ones you'd actually use."
                    : `The highest-voted launches ${activeTab === "yearly" ? `of ${year}` : `this ${activeTab === "weekly" ? "week" : "month"}`}, grouped by category.`}
                </p>
                <Link
                  href="/cited-by-ai"
                  className="group mt-4 inline-flex max-w-full items-center gap-2.5 rounded-full border border-signal/30 bg-signal/10 py-1.5 pl-1.5 pr-4 text-sm text-ink transition-colors hover:border-signal/60 hover:bg-signal/15"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-signal text-white" aria-hidden>
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                      <path d="M12 2c.4 3.9 1.6 6.5 3.4 8.1C17 11.7 19.4 12.6 22 13c-2.6.4-5 1.3-6.6 2.9C13.6 17.5 12.4 20.1 12 24c-.4-3.9-1.6-6.5-3.4-8.1C7 14.3 4.6 13.4 2 13c2.6-.4 5-1.3 6.6-2.9C10.4 8.5 11.6 5.9 12 2z" />
                    </svg>
                  </span>
                  <span className="min-w-0 truncate">
                    <span className="font-medium">Google&apos;s AI Overviews cite launches from here.</span>{" "}
                    <span className="font-semibold text-signal group-hover:underline">See the proof</span>
                  </span>
                </Link>
              </div>
              {(isHome || activeTab === "daily") && (
                <div className="lg:pt-1">
                  <NextLaunchCountdown variant="compact" />
                </div>
              )}
            </div>
            <div className="relative mt-5 pt-4 border-t border-hairline flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {!isHome && (
                <nav aria-label="Leaderboard timeframe" className="-mx-1 overflow-x-auto no-scrollbar">
                  <ul className="flex gap-1 p-1 rounded-full bg-surface border border-hairline w-max">
                    {TABS.map((t) => (
                      <li key={t}>
                        <a
                          href={TAB_PATHS[t]}
                          onClick={(e) => handleTabChange(t, e)}
                          aria-current={activeTab === t ? "page" : undefined}
                          className={`block px-3.5 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                            activeTab === t ? "bg-ink text-void" : "text-ink-dim hover:text-ink"
                          }`}
                        >
                          {tabLabel[t]}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
              <AskAiLinks />
            </div>
          </header>
        )}

        {isHome && weekTabs.length > 0 && (
          <WeekRail weeks={weekTabs} active={activeWeek} hrefFor={weekHref} onSelect={handleWeekChange} />
        )}

        {!grouped ? (
          <section aria-labelledby="launched-products-heading" className="space-y-3.5">
            <div className="flex items-end justify-between gap-3 px-0.5">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal font-semibold">Discover</p>
                <h2 id="launched-products-heading" className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-ink">{isHome ? "Launched products" : "Top products"}</h2>
                <p className="mt-1 text-xs sm:text-sm text-ink-dim">{isHome ? "Fresh ideas, ranked by the community." : "Standout products, ranked by the community."}</p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink-dim tabular-nums">
                <span aria-hidden className={`size-1.5 rounded-full bg-signal ${loading ? "animate-pulse" : ""}`} />
                {feedData.totalCount.toLocaleString()} {feedData.totalCount === 1 ? "launch" : "launches"}
              </span>
            </div>
            {loading ? (
              <ul className="space-y-2.5" aria-busy="true" aria-label="Loading products">
                {Array.from({ length: 6 }).map((_, i) => (
                  <li key={i} className="h-[88px] rounded-2xl border border-hairline bg-card animate-pulse" />
                ))}
              </ul>
            ) : products.length > 0 ? (
              <ol className="space-y-2.5">
                {products.map((prod, i) => (
                  <ProductRow
                    key={prod.id}
                    prod={prod}
                    rank={(currentPage - 1) * 50 + i + 1}
                    tab={activeTab}
                    categoryHref={categoryHrefFor(prod.category)}
                    rankLabel={pastWeek ? "of the week" : undefined}
                  />
                ))}
              </ol>
            ) : (
              <EmptyBoard tab={activeTab} onSwitch={handleTabChange} />
            )}
          </section>
        ) : loading ? (
          <ul className="space-y-2.5" aria-busy="true" aria-label="Loading products">
            {Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="h-[88px] rounded-2xl border border-hairline bg-card animate-pulse" />
            ))}
          </ul>
        ) : categoryGroups.length > 0 ? (
          <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
            {categoryGroups.map((group) => (
              <section key={group.name} aria-labelledby={`cat-${slugify(group.name)}`} className="rounded-[calc(var(--radius-card)+4px)] border border-hairline bg-card p-2 sm:p-3">
                <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-2">
                  <h2 id={`cat-${slugify(group.name)}`} className="text-base font-semibold text-ink">
                    {group.name}
                    <span className="ml-2 text-xs font-normal text-ink-faint">
                      {group.total} {group.total === 1 ? "launch" : "launches"}
                    </span>
                  </h2>
                  <Link href={group.href} className="shrink-0 text-xs font-semibold text-signal hover:underline">
                    View category
                  </Link>
                </div>
                <ol className="space-y-1">
                  {group.top.map((prod, idx) => (
                    <li key={prod.id} className="group relative flex items-center gap-3 p-2 rounded-xl hover:bg-surface transition-colors">
                      <span className={`w-6 text-center font-display font-black text-lg ${idx === 0 ? "text-signal" : "text-ink-faint"}`}>{idx + 1}</span>
                      <ProductLogo src={prod.logoUrl} name={prod.name} size={44} />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[15px] font-semibold text-ink truncate">
                          <Link
                            href={`/product/${prod.slug || slugify(prod.name)}`}
                            prefetch={false}
                            className="after:absolute after:inset-0 after:rounded-xl group-hover:text-signal transition-colors"
                          >
                            {prod.name}
                          </Link>
                        </h3>
                        <p className="text-[13px] text-ink-dim truncate">{prod.tagline}</p>
                      </div>
                      <UpvoteButton productId={prod.id} voteCount={prod.votes ?? prod.voteCount ?? 0} emphasis={idx === 0} />
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : (
          <EmptyBoard tab={activeTab} onSwitch={handleTabChange} />
        )}

        {feedData.totalPages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setCurrentPage((p) => Math.max(p - 1, 1));
                feedContainerRef.current?.scrollIntoView({ behavior: "smooth" });
              }}
              disabled={currentPage <= 1 || loading}
              className="h-10 px-4 rounded-full border border-hairline bg-card text-sm font-medium text-ink disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface"
            >
              Previous
            </button>
            <span className="text-xs text-ink-dim tabular-nums">
              Page <strong className="text-ink">{currentPage}</strong> of {feedData.totalPages}, {feedData.totalCount} products
            </span>
            <button
              type="button"
              onClick={() => {
                setCurrentPage((p) => Math.min(p + 1, feedData.totalPages));
                feedContainerRef.current?.scrollIntoView({ behavior: "smooth" });
              }}
              disabled={currentPage >= feedData.totalPages || loading}
              className="h-10 px-4 rounded-full bg-ink text-void text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90"
            >
              Next
            </button>
          </nav>
        )}

        {showEditorial && <HomeEditorialSection categories={initialCategories} liveProducts={liveTopProducts} />}
      </div>
    </MainLayoutShell>
  );
}

function EmptyBoard({ tab, onSwitch }: { tab: FeedTab; onSwitch: (t: FeedTab, e?: React.MouseEvent) => void }) {
  return (
    <div className="rounded-[calc(var(--radius-card)+4px)] border border-dashed border-hairline bg-card px-6 py-14 text-center">
      <p className="font-display font-black uppercase text-xl text-ink">
        {tab === "daily" ? "Today's board is warming up" : "Nothing ranked here yet"}
      </p>
      <p className="mt-2 text-sm text-ink-dim max-w-md mx-auto">
        {tab === "daily"
          ? withLaunchTime("The next batch of launches goes live at 6:00 AM IST. Get your product in the queue — launching is free.")
          : "Launches appear here as soon as they collect votes."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Link href="/submit" className="inline-flex items-center h-10 px-5 rounded-full bg-signal text-white text-sm font-semibold hover:brightness-110">
          Launch your product
        </Link>
        {tab !== "weekly" && (
          <Link
            href={TAB_PATHS.weekly}
            onClick={(e) => onSwitch("weekly", e)}
            className="inline-flex items-center h-10 px-5 rounded-full border border-hairline text-sm font-medium text-ink hover:bg-surface"
          >
            See this week&apos;s best
          </Link>
        )}
      </div>
    </div>
  );
}
