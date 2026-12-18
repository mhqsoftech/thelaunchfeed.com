"use client";

import React, { useEffect, useRef, useState } from "react";
import { LaunchTime } from "@/components/ui/LaunchTime";
import { RocketIcon } from "@/components/ui/RocketLaunch";

/**
 * Accepts what people actually type or paste ("acme.com", "www.acme.com",
 * "github.com/you/repo") and returns a full URL, or null if it can't be one.
 */
export function normalizeProductUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const { hostname, username } = new URL(withScheme);
    return hostname.includes(".") && !hostname.endsWith(".") && !username ? withScheme : null;
  } catch {
    return null;
  }
}

/**
 * Shown in order while the request runs, as a pre-launch checklist; the last
 * one holds until it returns.
 */
const EXTRACTION_STATUS: ((host: string) => string)[] = [
  (host) => `Pre-flight check: reading ${host}`,
  () => "Loading cargo: features and pricing",
  () => "Systems check: tech stack",
  () => "Fuelling up: writing your listing",
];
const STATUS_INTERVAL_MS = 6000;

/** The four pre-flight stages, one per status line above. */
const PREP_STAGES = ["Read your site", "Features and pricing", "Tech stack", "Write your listing"];

const EXAMPLE_PRODUCT_URL = "/product/vidstats";
const EXAMPLE_LOGO =
  "https://br-frosty-moon-ayumx59h.storage.c-5.us-east-2.aws.neon.tech/thelaunchfeed/logos/1792093742943-onxlj9.webp";

/**
 * Every field /api/autofill can fill, grouped like the form, with the values from
 * the live VidStats listing (long text shortened). `null` is a field that listing
 * has no value for, shown as blank because that's what a visitor would get.
 */
const EXAMPLE_LISTING: { title: string; rows: { label: string; value: React.ReactNode | null }[] }[] = [
  {
    title: "01 Core identity",
    rows: [
      {
        label: "Logo",
        value: (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={EXAMPLE_LOGO} alt="VidStats logo" width={24} height={24} loading="lazy" className="inline-block w-6 h-6 rounded-md" />
        ),
      },
      { label: "Name", value: "VidStats" },
      { label: "Tagline", value: "Grow your YouTube channel with VidStats, the leading AI YouTube analytics platform" },
      { label: "Category", value: "Analytics" },
      { label: "Tags", value: null },
      { label: "Maker", value: "Menajul · @minhaj" },
      { label: "Website", value: "vidstats.pro" },
      { label: "Demo video", value: null },
    ],
  },
  {
    title: "02 Pitch and pricing",
    rows: [
      {
        label: "Overview",
        value:
          "VidStats is an innovative platform designed to empower YouTube creators with advanced analytics and growth tools. By leveraging AI technology, VidStats provides real-time insights into channel performance…",
      },
      { label: "Feature 1", value: "AI-powered analysis of comments to understand audience sentiment and detect emotions." },
      { label: "Feature 2", value: "Data-driven recommendations for the best times to upload videos to maximize views and engagement." },
      { label: "Feature 3", value: "Personalized video ideas based on audience preferences and current trends to boost viral potential." },
      {
        label: "Audience",
        value: "YouTube creators seeking to enhance their channel performance through data-driven insights and AI-powered tools.",
      },
      { label: "Free", value: "$0/month" },
      { label: "Pro", value: "$5/month" },
      { label: "Enterprise", value: null },
      { label: "Payments", value: "Stripe" },
    ],
  },
  {
    title: "03 Architecture",
    rows: [
      { label: "Tech stack", value: "Next.js, Google Analytics, Clerk, Vercel" },
      { label: "Hosting", value: "Vercel, Vercel Edge Network" },
      { label: "GitHub", value: null },
      { label: "API", value: "vidstats.pro/api" },
      { label: "Security", value: "HTTPS/TLS, HSTS, Content-Security-Policy, X-Frame-Options: DENY, Referrer-Policy…" },
    ],
  },
  {
    title: "04 Founder story",
    rows: [
      {
        label: "Origin",
        value:
          "VidStats began as a personal project aimed at helping a small group of creators navigate the complexities of YouTube's data landscape…",
      },
      {
        label: "Thesis",
        value:
          "At VidStats, we believe that every creator deserves access to powerful analytics tools that can help them succeed…",
      },
    ],
  },
  {
    title: "05 Changelog and roadmap",
    rows: [
      { label: "Version", value: "v1.0" },
      { label: "Changelog", value: "Initial public launch — AI-powered YouTube analytics and growth tools." },
      { label: "Next up", value: "Expand the range of AI-driven content optimization features." },
      { label: "Later", value: "Introduce new tools for deeper audience engagement analysis." },
    ],
  },
  {
    title: "06 Revenue",
    rows: [{ label: "Monthly", value: null }],
  },
  {
    title: "07 FAQ and support",
    rows: [
      { label: "Question", value: "What is VidStats?" },
      {
        label: "Answer",
        value:
          "VidStats is an AI-powered analytics platform designed to help YouTube creators analyze their channel performance, optimize content, and grow their audience…",
      },
      { label: "Question", value: "Do I need to connect my YouTube channel?" },
      {
        label: "Answer",
        value: "Yes, connecting your YouTube channel allows VidStats to access your channel data and provide personalized analytics and recommendations.",
      },
      { label: "Support", value: "support@vidstats.pro" },
    ],
  },
];

function hostOf(url: string): string {
  const normalized = normalizeProductUrl(url);
  if (!normalized) return "your site";
  return new URL(normalized).hostname.replace(/^www\./, "");
}

export function AutofillStart({
  url,
  onUrlChange,
  onSubmit,
  onManual,
  isExtracting,
  error,
}: {
  url: string;
  onUrlChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onManual: () => void;
  isExtracting: boolean;
  error: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [statusIndex, setStatusIndex] = useState(0);

  // Ready to paste on desktop. Skipped on touch, where focus opens the keyboard
  // over the page before the visitor has read what it's for.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (!isExtracting) return;
    setStatusIndex(0);
    const timer = setInterval(
      () => setStatusIndex((i) => Math.min(i + 1, EXTRACTION_STATUS.length - 1)),
      STATUS_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, [isExtracting]);

  const stage = isExtracting ? statusIndex : -1;
  const progress = isExtracting ? ((statusIndex + 0.5) / PREP_STAGES.length) * 100 : 0;

  return (
    <section className="tlf-prep relative overflow-hidden rounded-[28px] border border-hairline bg-card font-sans">
      <div className="tlf-prep-glow pointer-events-none absolute inset-x-0 top-0 h-64" aria-hidden />

      <div className="relative mx-auto max-w-2xl px-5 pt-10 pb-8 sm:px-10 sm:pt-14 text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-hairline bg-void/70 px-3 py-1 text-xs text-ink-dim">
          <span className="relative flex h-1.5 w-1.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full rounded-full bg-signal opacity-60 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
          </span>
          Next launch window <LaunchTime showIst />
        </p>

        <h1 className="mt-5 text-[30px] sm:text-[44px] font-semibold tracking-tight leading-[1.08] text-ink text-balance">
          Paste your link.
          <br />
          <span className="text-signal">We&apos;ll prep your launch.</span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-dim">
          We read your website or GitHub repo and draft every section of your listing. You review it, then launch.
        </p>

        <form onSubmit={onSubmit} noValidate className="mt-7">
          <div
            className={`tlf-prep-bar flex flex-col gap-2 rounded-2xl border bg-void p-2 text-left sm:flex-row sm:items-center sm:rounded-full sm:p-1.5 sm:pl-5 ${
              error ? "border-signal" : "border-hairline"
            }`}
          >
            <label className="flex min-w-0 flex-1 items-center gap-3 px-3 sm:px-0">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-ink-faint" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" strokeLinecap="round" />
                <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" strokeLinecap="round" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={url}
                readOnly={isExtracting}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="yourproduct.com"
                aria-label="Your website or GitHub repo link"
                aria-invalid={Boolean(error)}
                className="tlf-field-input h-12 w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-faint focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isExtracting}
              aria-busy={isExtracting}
              // While prepping, the button fills like a fuel gauge with the pre-flight progress.
              style={{ "--fuel": `${isExtracting ? Math.max(8, progress) : 0}%` } as React.CSSProperties}
              className="tlf-prep-btn inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-3 rounded-xl pl-1.5 pr-5 text-[15px] font-semibold text-white disabled:cursor-wait sm:rounded-full"
            >
              <span className="tlf-prep-rocket h-9 w-9" aria-hidden>
                <RocketIcon className={`tlf-rk-icon h-[18px] w-[18px] ${isExtracting ? "tlf-rk-prepping" : ""}`} />
              </span>
              <span>{isExtracting ? "Prepping launch" : "Prep my launch"}</span>
              {!isExtracting && (
                <kbd className="tlf-prep-kbd hidden sm:inline-flex" aria-hidden>
                  ↵
                </kbd>
              )}
            </button>
          </div>

          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-signal">
              {error}
            </p>
          ) : (
            <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-[13px] text-ink-dim">
              {["Website or GitHub repo", "No sign-up to try", "Edit everything before launch"].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-verified" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                    <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          )}
        </form>
      </div>

      {/* Pre-flight track: what happens after the click, and live progress while it runs. */}
      <div className="relative border-t border-hairline bg-void/40 px-5 py-6 sm:px-10">
        <div className="mx-auto max-w-2xl">
          <p aria-live="polite" className="mb-4 flex items-center justify-between gap-3 text-xs">
            <span className={`truncate font-medium ${isExtracting ? "text-signal" : "text-ink-dim"}`}>
              {isExtracting ? `${EXTRACTION_STATUS[statusIndex](hostOf(url))}…` : "Pre-flight checklist"}
            </span>
            <span className="shrink-0 text-ink-faint">{isExtracting ? "Up to a minute" : "About 30–60 seconds"}</span>
          </p>

          <div className="relative">
            <div className="absolute left-[12.5%] right-[12.5%] top-[11px] h-px bg-hairline" aria-hidden />
            <div
              className="absolute left-[12.5%] top-[11px] h-px bg-signal transition-[width] duration-700 ease-out"
              style={{ width: `${Math.max(0, progress - 12.5)}%` }}
              aria-hidden
            />
            <ol className="relative grid grid-cols-4">
              {PREP_STAGES.map((label, i) => {
                const done = stage > i;
                const active = stage === i;
                return (
                  <li key={label} className="flex flex-col items-center gap-2 text-center">
                    <span
                      className={`flex h-[23px] w-[23px] items-center justify-center rounded-full border text-[11px] font-semibold transition-colors ${
                        done
                          ? "border-signal bg-signal text-white"
                          : active
                            ? "border-signal bg-card text-signal shadow-[0_0_0_4px_var(--color-signal-dim)]"
                            : "border-hairline bg-card text-ink-faint"
                      }`}
                    >
                      {done ? (
                        <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden>
                          <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : active ? (
                        <RocketIcon className="tlf-rk-prepping h-3.5 w-3.5 text-signal" />
                      ) : (
                        i + 1
                      )}
                    </span>
                    <span className={`text-[11px] leading-tight sm:text-xs ${active ? "font-semibold text-ink" : done ? "text-ink" : "text-ink-faint"}`}>
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px]">
            {!isExtracting && (
              <button
                type="button"
                onClick={onManual}
                className="cursor-pointer font-medium text-ink underline decoration-hairline underline-offset-4 transition-colors hover:text-signal hover:decoration-signal"
              >
                Fill in the form yourself
              </button>
            )}
            <details className="group w-full sm:w-auto [&_summary::-webkit-details-marker]:hidden">
              <summary className="mx-auto w-max cursor-pointer list-none text-ink-dim transition-colors hover:text-ink">
                <span className="group-open:hidden">See an example listing</span>
                <span className="hidden group-open:inline">Hide the example</span>
              </summary>
              <div className="mt-4 rounded-2xl border border-hairline bg-card p-4 text-left sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-ink">What you get back</span>
                  <a href={EXAMPLE_PRODUCT_URL} target="_blank" rel="noopener" className="text-ink-dim underline underline-offset-2 hover:text-signal">
                    VidStats, live listing
                  </a>
                </div>
                <div className="sm:columns-2 gap-6 text-xs">
                  {EXAMPLE_LISTING.map((group) => (
                    <section key={group.title} className="break-inside-avoid pb-4 space-y-2">
                      <h2 className="border-b border-hairline pb-1.5 text-[11px] font-semibold text-ink">{group.title}</h2>
                      <dl className="space-y-1.5">
                        {group.rows.map((row, rowIndex) => (
                          <div key={`${group.title}-${rowIndex}`} className="grid grid-cols-[4.75rem_1fr] items-baseline gap-2">
                            <dt className="text-[11px] text-ink-faint">{row.label}</dt>
                            <dd className="min-w-0 break-words leading-snug text-ink">
                              {row.value ?? <span className="italic opacity-60">Blank, not found</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                </div>
                <p className="border-t border-hairline pt-2.5 text-[11px] leading-relaxed text-ink-dim">
                  Anything we can&apos;t find on your site stays blank for you to add. You add screenshots and pick your launch option yourself.
                </p>
              </div>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The left rail on the start screen, in place of the seven-step progress list. */
export function AutofillStartRail() {
  const steps = [
    { title: "Paste your link", sub: "Website or GitHub repo" },
    { title: "Check the draft", sub: "Edit it and add what's missing" },
    { title: "Pick a launch", sub: "Free or paid placement" },
  ];
  return (
    <section className="space-y-3 font-sans">
      <h2 className="text-sm font-semibold text-ink">How it works</h2>
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-2.5">
            <span
              className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                i === 0 ? "bg-signal text-void" : "border border-hairline text-ink-dim"
              }`}
            >
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink leading-snug">{step.title}</span>
              <span className="block text-xs text-ink-dim">{step.sub}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-ink-dim border-t border-hairline pt-3">
        Goes live <LaunchTime />
      </p>
    </section>
  );
}
