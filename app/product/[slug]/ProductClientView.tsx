"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { retryImport } from "@/lib/retry-import";
import Link from "@/components/ui/SiteLink";
import { UpvoteMark } from "@/components/ui/UpvoteMark";
import { useRouter, usePathname } from "next/navigation";
import { getStoredSession, saveSession, type UserSession } from "@/app/data";
import { toggleVote, toggleBookmark } from "@/app/actions/interactions";
import { trackAnalyticsEvent } from "@/app/lib/analytics";
import type { ProductAward, AccoladeItem } from "@/lib/awards";

const EmbeddableAwardWidget = dynamic(() => retryImport(() => import("@/app/components/EmbeddableAwardWidget")));
const VerifiedRevenueChart = dynamic(() => retryImport(() => import("@/app/components/VerifiedRevenueChart")));

export function ProductLogo({ src, name, priority = false }: { src?: string | null; name: string; priority?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  return <span className="relative block size-full">
    <span aria-hidden className="absolute inset-0 grid place-items-center font-display text-signal font-black">{name.slice(0, 1).toUpperCase()}</span>
    {src && failed !== src && <img src={src} alt="" loading={priority ? "eager" : "lazy"} className={`absolute inset-0 size-full object-cover ${loaded === src ? "opacity-100" : "opacity-0"}`}
      ref={img => { if (img?.complete && !img.naturalWidth) setFailed(src); else if (img?.complete) setLoaded(src); }} onLoad={() => setLoaded(src)} onError={() => setFailed(src)} />}
  </span>;
}

function useSession() {
  const [session, setSession] = useState<UserSession | null>(null);
  useEffect(() => {
    const sync = () => setSession(getStoredSession());
    sync();
    window.addEventListener("authChanged", sync);
    return () => window.removeEventListener("authChanged", sync);
  }, []);
  return session;
}

export function ProductActions({ id, votes }: { id: string; votes: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const hasVoted = session?.upvotedProductIds?.includes(id) ?? false;
  const isSaved = session?.savedProductIds?.includes(id) ?? false;
  const [upvotes, setUpvotes] = useState(votes);
  const [busy, setBusy] = useState<"vote" | "save">();
  const [message, setMessage] = useState("");
  const [upvoteLaunch, setUpvoteLaunch] = useState(false);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2500);
    return () => clearTimeout(timer);
  }, [message]);

  async function interact(action: "vote" | "save") {
    if (busy) return;
    const user = getStoredSession();
    if (!user) {
      router.push(`/handler/sign-in?after_auth_return_to=${encodeURIComponent(pathname)}`);
      return;
    }
    const vote = action === "vote";
    const key = vote ? "upvotedProductIds" : "savedProductIds";
    const previous = user[key]?.includes(id) ?? false;
    const update = (active: boolean) => {
      const latest = getStoredSession();
      if (!latest || latest.id !== user.id) return;
      const ids = new Set(latest[key] ?? []);
      if (active) ids.add(id);
      else ids.delete(id);
      saveSession({ ...latest, [key]: Array.from(ids) });
    };
    setBusy(action);
    update(!previous);
    if (vote) {
      setUpvotes(Math.max(0, upvotes + (previous ? -1 : 1)));
      if (!previous) {
        setUpvoteLaunch(true);
        setTimeout(() => setUpvoteLaunch(false), 650);
      }
    }
    try {
      if (vote) {
        const result = await toggleVote(id);
        if (result.error !== undefined) {
          update(previous);
          setUpvotes(upvotes);
          setMessage(result.error);
          return;
        }
        setUpvotes(result.voteCount);
        update(result.voted);
        trackAnalyticsEvent("product_interaction", {
          interaction_type: "vote",
          item_id: id,
          active: result.voted,
          surface: "product_page",
        });
      } else {
        const result = await toggleBookmark(id);
        update(result.saved);
        trackAnalyticsEvent("product_interaction", {
          interaction_type: "save",
          item_id: id,
          active: result.saved,
          surface: "product_page",
        });
      }
    } catch {
      update(previous);
      setUpvotes(upvotes);
      setMessage("Couldn’t save that change. Please try again.");
    } finally {
      setBusy(undefined);
    }
  }

  async function share() {
    const url = location.origin + pathname;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Link copied");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) window.prompt("Copy product link", url);
    }
  }

  const iconButton = "inline-flex shrink-0 items-center justify-center size-11 rounded-xl border border-hairline hover:border-signal/50 hover:text-signal cursor-pointer text-ink-dim aria-pressed:text-signal aria-pressed:bg-signal-dim";
  return <>
    <button type="button" aria-label={`Upvote · ${upvotes} votes`} aria-pressed={hasVoted} disabled={!!busy}
      data-launch={upvoteLaunch} aria-busy={busy === "vote"} onClick={() => interact("vote")}
      className="tlf-upvote flex h-11 items-center justify-center gap-1.5 rounded-xl border border-hairline px-2 sm:px-4 font-semibold hover:border-signal/50 cursor-pointer aria-pressed:bg-signal-dim aria-pressed:border-signal/40">
      <UpvoteMark className="size-[18px]" />
      <span className="hidden sm:inline">{hasVoted ? "Upvoted" : "Upvote"}</span>
      <span className="tlf-upvote-count tabular-nums">{upvotes}</span>
    </button>
    <div className="flex items-center gap-1.5 sm:gap-2 ml-auto relative">
      <button type="button" aria-label="Save product" title={isSaved ? "Remove from saved" : "Save product"} aria-pressed={isSaved} disabled={!!busy} onClick={() => interact("save")} className={iconButton}>
        <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill={isSaved ? "currentColor" : "none"} aria-hidden><path d="M5 3h14v18l-7-5-7 5z"/></svg>
      </button>
      <button type="button" aria-label="Share product" title="Share product" onClick={share} className={iconButton}>
        <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden><path d="M12 15V2m-5 5 5-5 5 5M4 11v10h16V11"/></svg>
      </button>
      {message && <span role="status" className="absolute bottom-full mb-2 right-0 rounded-xl bg-ink text-void text-xs px-3 py-2 w-max max-w-52">{message}</span>}
    </div>
  </>;
}

export function Awards({ awards, ownerId, slug }: {
  awards: Pick<AccoladeItem, "id" | "shortTag" | "title" | "downloadUrl" | "badgeAwardParam">[];
  ownerId: string;
  slug: string;
}) {
  const owner = useSession()?.id === ownerId;
  return awards.map(award => {
    const props = { className: "inline-flex items-center text-xs font-medium gap-1 rounded-lg px-2 py-1 bg-signal-dim text-signal hover:underline",
      children: <><span aria-hidden>✦</span>{award.shortTag}</> };
    return owner
      ? <a key={award.id} {...props} title={`Download ${award.title}`} download href={award.downloadUrl} />
      : <Link key={award.id} {...props} title={award.title} prefetch={false} href={`/badges/${slug}?award=${award.badgeAwardParam}`} />;
  });
}

export function Revenue(props: React.ComponentProps<typeof VerifiedRevenueChart>) {
  return <VerifiedRevenueChart {...props} />;
}

export function FounderTools({ product, eligibleAwards }: {
  product: { ownerId: string; slug: string; name: string; votes: number; revenue: string };
  eligibleAwards: ProductAward[];
}) {
  if (useSession()?.id !== product.ownerId) return null;
  return <>
          <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-signal/30 bg-signal/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Get {product.name} in front of more people</p>
              <p className="mt-0.5 text-xs text-ink-dim leading-relaxed">
                30 days in the Featured ticker on every page from $5, or the sidebar Spotlight from $1 for 3 days. One-time payments.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link
                href="/profile?tab=subscriptions"
                className="inline-flex h-10 items-center rounded-full bg-signal px-4 text-sm font-semibold text-on-signal hover:brightness-110"
              >
                Promote this product
              </Link>
              <Link href="/pricing" className="inline-flex h-10 items-center rounded-full border border-hairline px-4 text-sm font-medium text-ink hover:bg-surface">
                See pricing
              </Link>
              <Link href={`/product/${product.slug}/results`} className="inline-flex h-10 items-center rounded-full border border-hairline px-4 text-sm font-medium text-ink hover:bg-surface">
                Share your results
              </Link>
            </div>
          </div>

    <section id="embed" className="space-y-3 scroll-mt-4">
      <h2 className="text-xl font-semibold">Your launch badges</h2>
      <EmbeddableAwardWidget productName={product.name} votes={product.votes} revenue={product.revenue} eligibleAwards={eligibleAwards} />
    </section>
  </>;
}
