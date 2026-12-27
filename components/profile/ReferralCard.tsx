"use client";

import { useEffect, useState, useTransition } from "react";
import { getMyReferrals, redeemReferralAction } from "@/app/actions/growth";
import { shareUrl } from "@/lib/dashboard-urls";

type Referrals = NonNullable<Awaited<ReturnType<typeof getMyReferrals>>>;

export function ReferralCard() {
  const [data, setData] = useState<Referrals | null>(null);
  const [productId, setProductId] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    getMyReferrals().then(setData).catch(() => setData(null));
  }, []);
  if (!data) return null;

  const link = shareUrl(`/r/${encodeURIComponent(data.username)}`);
  const chosen = productId || data.products[0]?.id || "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy your link", link);
    }
  }

  function redeem() {
    start(async () => {
      const result = await redeemReferralAction(chosen).catch(() => ({ ok: false as const, error: "That didn't go through. Please try again." }));
      setNote(result.ok ? "Booked. Your 3-day Spotlight is under Subscriptions." : result.error);
      const fresh = await getMyReferrals().catch(() => null);
      if (fresh) setData(fresh);
    });
  }

  return (
    <section aria-labelledby="referrals" className="space-y-4 rounded-lg border border-hairline bg-card p-4 font-sans sm:p-5">
      <div>
        <h2 id="referrals" className="text-base font-semibold text-ink">Refer a founder, get a free Spotlight</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-dim">
          When someone new signs up through your link and their first launch goes live, you get 3 days in the sidebar Spotlight.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input readOnly value={link} aria-label="Your referral link" onFocus={(e) => e.target.select()} className="h-11 min-w-0 shrink-0 sm:flex-1 rounded-lg border border-hairline bg-void px-3 font-mono text-xs text-ink" />
        <button type="button" onClick={copy} className="h-11 shrink-0 cursor-pointer rounded-lg bg-signal px-5 text-sm font-semibold text-on-signal hover:brightness-110">
          {copied ? "Link copied" : "Copy link"}
        </button>
      </div>
      <p className="text-sm text-ink-dim">
        <strong className="text-ink">{data.signedUp}</strong> signed up, <strong className="text-ink">{data.launched}</strong> launched,{" "}
        <strong className="text-ink">{data.credits}</strong> {data.credits === 1 ? "credit" : "credits"} to use
      </p>
      {data.credits > 0 && (data.products.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-hairline pt-4 sm:flex-row sm:items-center">
          <label htmlFor="referral-product" className="text-sm text-ink">Spotlight</label>
          <select id="referral-product" value={chosen} onChange={(e) => setProductId(e.target.value)} className="h-11 min-w-0 shrink-0 sm:flex-1 rounded-lg border border-hairline bg-void px-3 text-sm text-ink">
            {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button type="button" onClick={redeem} disabled={pending} className="h-11 shrink-0 cursor-pointer rounded-lg border border-signal px-5 text-sm font-semibold text-signal hover:bg-signal/10 disabled:opacity-60">
            {pending ? "Booking…" : "Use 1 credit"}
          </button>
        </div>
      ) : (
        <p className="border-t border-hairline pt-4 text-sm text-ink-dim">You can use your credit once one of your products is live.</p>
      ))}
      <p role="status" className="text-sm text-ink empty:hidden">{note}</p>
    </section>
  );
}
