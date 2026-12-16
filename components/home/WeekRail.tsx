"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import type { WeekTab } from "@/lib/queries/board";
import { getWeeklyCycleRangeForStart } from "@/lib/schedule";

/** The week after `start` (an IST Monday, YYYY-MM-DD), for the greyed "Next" card. */
function nextWeekOf(start: string) {
  const [y, m, d] = start.split("-").map(Number);
  const from = new Date(y, m - 1, d + 7);
  const to = new Date(y, m - 1, d + 13);
  const key = format(from, "yyyy-MM-dd");
  const week = Number(getWeeklyCycleRangeForStart(key)?.key.split("-W")[1] ?? 0);
  const range = `${format(from, "MMM d")} – ${format(to, from.getMonth() === to.getMonth() ? "d" : "MMM d")}`;
  return { week, range };
}

/**
 * The home page's week picker: a horizontally scrolling timeline of weekly
 * boards, newest first. Each card carries the ISO week, its dates and a
 * small volume bar (launches that week relative to the busiest week shown),
 * so the strip doubles as a histogram of launch activity.
 */
export function WeekRail({
  weeks,
  active,
  hrefFor,
  onSelect,
}: {
  weeks: WeekTab[];
  active: string;
  hrefFor: (w: WeekTab) => string;
  onSelect: (w: WeekTab, e: React.MouseEvent) => void;
}) {
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  // Phones: side padding that lets the selected week sit in the middle of the
  // rail, even the live week, which is first in the list.
  const [centerPad, setCenterPad] = useState<{ left: number; right: number } | null>(null);
  const live = weeks.find((w) => w.current);
  const upcoming = live ? nextWeekOf(live.start) : null;
  const peak = Math.max(1, ...weeks.map((w) => w.count));

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  const isPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;

  // Track the edges as the rail scrolls or resizes, and size the phone padding
  // so the selected card can be centred.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sync = () => {
      const card = el.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement;
      if (!isPhone() || !card) {
        setCenterPad(null);
      } else {
        const half = Math.max(4, (el.clientWidth - card.offsetWidth) / 2);
        // The greyed next-week card fills the space left of the live week, so
        // the left padding only needs to cover what that card does not.
        const next = el.querySelector<HTMLElement>("[data-upcoming]");
        const used = next ? next.offsetWidth + 8 : 0;
        setCenterPad({ left: Math.max(4, half - used), right: half });
      }
      measure();
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, active]);

  // Keep the selected week clear of the edge fades (on load and on change).
  const firstPaint = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement;
    if (!el || !card) return;
    const left = card.offsetLeft - el.offsetLeft;
    const right = left + card.offsetWidth;
    let target: number | null = null;
    if (isPhone()) {
      // Phones: always centre the selected week.
      target = Math.max(0, left - (el.clientWidth - card.offsetWidth) / 2);
    } else {
      const gutter = 56;
      if (left - gutter < el.scrollLeft) target = Math.max(0, left - gutter);
      else if (right + gutter > el.scrollLeft + el.clientWidth) target = right + gutter - el.clientWidth;
    }
    if (target !== null) el.scrollTo({ left: target, behavior: firstPaint.current ? "auto" : "smooth" });
    firstPaint.current = false;
  }, [active, centerPad]);

  const nudge = (dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <nav aria-label="Browse by week" className="relative -mx-1">
      <ul
        ref={scroller}
        onScroll={measure}
        className="flex gap-2 overflow-x-auto no-scrollbar snap-x px-1 py-1 max-sm:pr-[calc(50%-72px)]"
        style={centerPad !== null ? { paddingLeft: centerPad.left, paddingRight: centerPad.right } : undefined}
      >
        {upcoming && (
          // Phones only: the coming week, greyed out, so the space left of the
          // centred live week is not blank. Not a link: it has no board yet.
          <li data-upcoming className="shrink-0 snap-center sm:hidden">
            <div
              role="img"
              aria-label={`Next week, ${upcoming.range}, starts at 6:00 AM IST on Monday`}
              className="flex min-w-[132px] items-stretch gap-3 rounded-xl border border-dashed border-hairline bg-surface/60 py-2 pl-3 pr-2.5 text-ink-faint select-none"
            >
              <span className="flex min-w-0 flex-col justify-center">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]">Next · Wk {upcoming.week}</span>
                <span className="mt-0.5 whitespace-nowrap text-[13px] font-semibold leading-tight tabular-nums">{upcoming.range}</span>
              </span>
              <span className="ml-auto flex flex-col items-center justify-end gap-1" aria-hidden>
                <span className="h-6 w-1.5 rounded-full bg-hairline" />
                <span className="font-mono text-[10px] leading-none">–</span>
              </span>
            </div>
          </li>
        )}
        {weeks.map((w) => {
          const on = w.start === active;
          const fill = w.count === 0 ? 0 : Math.max(0.2, w.count / peak);
          const tag = w.current ? "Live" : w.label === "Last week" ? "Last week" : null;
          return (
            <li key={w.start} className="shrink-0 snap-center sm:snap-start">
              <a
                href={hrefFor(w)}
                onClick={(e) => onSelect(w, e)}
                aria-current={on ? "page" : undefined}
                aria-label={`${w.current ? "This week" : w.label === "Last week" ? "Last week" : `Week ${w.week}`}, ${w.range}, ${w.count} ${w.count === 1 ? "launch" : "launches"}`}
                className={`group relative flex items-stretch gap-3 min-w-[132px] rounded-xl border pl-3 pr-2.5 py-2 transition-[border-color,background-color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-void ${
                  on
                    ? "border-signal/50 bg-signal-dim text-ink shadow-[0_10px_24px_-18px_var(--color-signal)]"
                    : "border-hairline bg-card text-ink hover:-translate-y-px hover:border-ink-faint hover:shadow-[var(--shadow-lift)] motion-reduce:hover:translate-y-0"
                }`}
              >
                {on && <span className="absolute inset-x-3 -top-px h-[2px] rounded-b bg-signal" aria-hidden />}
                <span className="flex min-w-0 flex-col justify-center">
                  <span
                    className={`flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
                      on ? "text-signal/80" : "text-ink-faint"
                    }`}
                  >
                    {w.current && (
                      <span className="relative flex h-1.5 w-1.5" aria-hidden>
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:animate-none" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
                      </span>
                    )}
                    {tag ? (
                      <>
                        <span className={w.current ? "text-signal" : undefined}>{tag}</span>
                        <span aria-hidden>·</span>
                      </>
                    ) : null}
                    <span>Wk {w.week}</span>
                  </span>
                  <span className="mt-0.5 whitespace-nowrap text-[13px] font-semibold leading-tight tabular-nums">{w.range}</span>
                </span>
                {/* launch volume, relative to the busiest week in the rail */}
                <span className="ml-auto flex flex-col items-center justify-end gap-1" aria-hidden>
                  <span className={`relative h-6 w-1.5 overflow-hidden rounded-full ${on ? "bg-signal/15" : "bg-surface"}`}>
                    <span
                      className={`absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-300 ${
                        on ? "bg-signal" : "bg-ink-faint/60 group-hover:bg-signal/70"
                      }`}
                      style={{ height: `${fill * 100}%` }}
                    />
                  </span>
                  <span className={`font-mono text-[10px] leading-none tabular-nums ${on ? "text-signal" : "text-ink-faint"}`}>
                    {w.count}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      {/* edge fades + arrows appear only when there is more to scroll */}
      {edges.left && (
        <div className="pointer-events-none absolute inset-y-0 left-0 flex w-14 items-center bg-gradient-to-r from-void via-void/80 to-transparent">
          <button
            type="button"
            onClick={() => nudge(-1)}
            aria-label="Scroll to newer weeks"
            className="pointer-events-auto ml-1 hidden h-8 w-8 items-center justify-center rounded-full border border-hairline bg-card text-ink shadow-sm hover:border-ink-faint sm:flex"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M12 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
      {edges.right && (
        <div className="pointer-events-none absolute inset-y-0 right-0 flex w-14 items-center justify-end bg-gradient-to-l from-void via-void/80 to-transparent">
          <button
            type="button"
            onClick={() => nudge(1)}
            aria-label="Scroll to earlier weeks"
            className="pointer-events-auto mr-1 hidden h-8 w-8 items-center justify-center rounded-full border border-hairline bg-card text-ink shadow-sm hover:border-ink-faint sm:flex"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
    </nav>
  );
}
