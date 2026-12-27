"use client";

import { useEffect, useState, useTransition } from "react";
import { getStoredSession } from "@/app/data";
import { setShareVisitors } from "@/app/actions/growth";

const button = "inline-flex h-11 cursor-pointer items-center rounded-full border border-hairline px-5 text-sm font-medium text-ink hover:bg-surface";

export function ResultsShare({ text, url }: { text: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const post = encodeURIComponent(text);
  const link = encodeURIComponent(url);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <div className="mt-8 flex flex-wrap gap-2">
      <button type="button" onClick={copy} aria-live="polite" className="inline-flex h-11 cursor-pointer items-center rounded-full bg-signal px-5 text-sm font-semibold text-on-signal hover:brightness-110">
        {copied ? "Link copied" : "Copy link"}
      </button>
      <a className={button} target="_blank" rel="noopener" href={`https://x.com/intent/post?text=${post}&url=${link}`}>Post on X</a>
      <a className={button} target="_blank" rel="noopener" href={`https://www.linkedin.com/sharing/share-offsite/?url=${link}`}>Share on LinkedIn</a>
      <a className={button} target="_blank" rel="noopener" href={`https://bsky.app/intent/compose?text=${encodeURIComponent(`${text} ${url}`)}`}>Post on Bluesky</a>
    </div>
  );
}

/** Only the maker sees this. Visitor numbers stay private until they turn them on. */
export function VisitorsToggle({ productId, ownerId, shared }: { productId: string; ownerId: string; shared: boolean }) {
  const [mine, setMine] = useState(false);
  const [on, setOn] = useState(shared);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    const sync = () => setMine(getStoredSession()?.id === ownerId);
    sync();
    window.addEventListener("authChanged", sync);
    return () => window.removeEventListener("authChanged", sync);
  }, [ownerId]);
  if (!mine) return null;

  function change(next: boolean) {
    setOn(next);
    start(async () => {
      const saved = await setShareVisitors(productId, next).catch(() => false);
      if (!saved) setOn(!next);
      setNote(saved ? "Saved. Reload to see the change." : "That didn't save. Please try again.");
    });
  }

  return (
    <div className="rounded-[calc(var(--radius-card)+4px)] border border-hairline p-5">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={on} disabled={pending} onChange={(e) => change(e.target.checked)} className="mt-1 size-4 accent-[var(--color-signal)]" />
        <span>
          <span className="block text-sm font-semibold text-ink">Show visitors sent on this page</span>
          <span className="block text-sm text-ink-dim">Only you can see this setting.</span>
        </span>
      </label>
      <p role="status" className="mt-2 text-xs text-ink-dim">{note}</p>
    </div>
  );
}
