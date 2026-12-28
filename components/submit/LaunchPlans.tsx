"use client";

import type { ReactNode } from "react";
import Link from "@/components/ui/SiteLink";
import { NextReleaseDate } from "@/components/ui/LaunchTime";
import { LAUNCH_PLANS, type LaunchTier } from "@/lib/launch-plans";
import { NEWSLETTER_TOP } from "@/lib/seo/facts";

/** Plan cards on the submit page: when each goes live, its link terms, perks and limits. */
export function LaunchPlanPicker({ value, onChange }: { value: LaunchTier; onChange: (tier: LaunchTier) => void }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-hairline bg-card p-4 sm:p-6 space-y-4 font-sans" aria-labelledby="pricing-heading">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="pricing-heading" className="text-base font-semibold text-ink">Choose your launch</h2>
          <p className="text-sm text-ink-dim">Paid launches go live right away. Free launches wait for the next daily batch.</p>
        </div>
        <Link href="/pricing" target="_blank" className="shrink-0 text-sm font-medium text-signal hover:underline">
          Compare plans
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {LAUNCH_PLANS.map((plan) => {
          const active = value === plan.tier;
          return (
            <button
              key={plan.tier}
              type="button"
              onClick={() => onChange(plan.tier)}
              aria-pressed={active}
              className={`relative text-left rounded-xl border p-4 flex flex-col gap-3 transition-all ${
                active ? "border-signal bg-signal-dim/40 shadow-[var(--shadow-card)]" : "border-hairline hover:border-ink-faint"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-ink">{plan.name}</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="font-display font-black text-2xl text-ink">{plan.price}</span>
                    {plan.tier > 0 && <span className="text-xs text-ink-dim">one-time</span>}
                  </div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${plan.tier === 10 ? "bg-signal text-white" : "bg-surface text-ink-dim"}`}>
                  {active ? "Selected" : plan.tag}
                </span>
              </div>

              <div className="space-y-2.5 border-y border-hairline py-3">
                <Fact label="Goes live">
                  {plan.tier === 0 ? <NextReleaseDate /> : "Instantly, once payment clears"}
                </Fact>
                <Fact label="Link to your site">{plan.link}</Fact>
                <Fact label="Before you launch">{plan.before}</Fact>
              </div>

              <ul className="space-y-1.5 text-[13px] text-ink-dim">
                {plan.perks.map((perk) => (
                  <li key={perk} className="flex gap-2">
                    <span className="text-signal" aria-hidden>✓</span>
                    <span>{perk}</span>
                  </li>
                ))}
                {plan.limits.map((limit) => (
                  <li key={limit} className="flex gap-2">
                    <span className="text-ink-faint" aria-hidden>✕</span>
                    <span>{limit}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-ink-dim">{label}</div>
      <div className="text-[13px] font-semibold leading-snug text-ink">{children}</div>
    </div>
  );
}

/**
 * The exact terms of the chosen plan, repeated right above the submit button.
 * `rejoinsQueue`: a launch that was rejected before waits for the next batch
 * even when it's paid, so the changes can be checked.
 */
export function LaunchTermsSummary({ tier, rejoinsQueue = false }: { tier: LaunchTier; rejoinsQueue?: boolean }) {
  const paid = tier !== 0;
  return (
    <div className="rounded-xl border border-signal/30 bg-signal/5 p-4 font-sans">
      <h2 className="text-sm font-semibold text-ink">
        {tier === 0 ? "Your free launch" : tier === 5 ? "Your $5 Featured launch" : "Your $10 Premium Spotlight launch"}
      </h2>
      <dl className="mt-3 space-y-3 text-[13px] leading-relaxed">
        <Term label="Goes live">
          {rejoinsQueue ? (
            <>
              <strong className="font-semibold"><NextReleaseDate /></strong>. This launch was sent back before, so it joins the next daily batch while we check your changes.
            </>
          ) : paid ? (
            <><strong className="font-semibold">Instantly, once payment clears.</strong> It doesn&apos;t wait for the daily batch.</>
          ) : (
            <><strong className="font-semibold"><NextReleaseDate /></strong>, with the next daily batch. Submit before then to be in it.</>
          )}
        </Term>
        <Term label="Link to your site">
          {paid ? (
            <><strong className="font-semibold">Permanent dofollow link.</strong> You don&apos;t need our badge, and the link stays after your 30 days end.</>
          ) : (
            <>
              <strong className="font-semibold">Dofollow only while our badge is on your site.</strong> We check about once a day. If the badge is gone, the link becomes nofollow. Put it back and the link is dofollow again after the next check.
            </>
          )}
        </Term>
        <Term label={paid ? "Placement" : "Not included"}>
          {tier === 10
            ? "30 days in both the Featured ticker and the Spotlight rail, starting when payment clears."
            : tier === 5
              ? "30 days in the Featured ticker on every page, starting when payment clears."
              : "The Featured ticker and the Spotlight rail."}
        </Term>
        <Term label="Yours to keep">
          Your product page stays up permanently, and upvotes rank it on the leaderboards. You also get a free founder page that lists your launches, with a public link to share: <strong className="font-semibold break-words">thelaunchfeed.com/founder/your-username</strong>. It opens when your first product goes live.
        </Term>
        <Term label="Newsletter">
          The week&apos;s top {NEWSLETTER_TOP} launches by upvotes go in our Monday email, each linked to its product page. {paid ? "Paying doesn't buy a place in it." : "Free and paid launches compete equally."}
        </Term>
        <Term label="Review">
          {paid && !rejoinsQueue
            ? "Listings that mention things like fake engagement or market manipulation are held until we've checked them. Everything else goes live without a wait."
            : "We review the queue before each batch. If something needs fixing, we send it back to you with the reason."}
        </Term>
      </dl>
    </div>
  );
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[8.5rem_1fr]">
      <dt className="text-ink-dim">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}
