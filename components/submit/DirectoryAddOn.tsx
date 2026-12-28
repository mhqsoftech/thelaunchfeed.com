"use client";

import Link from "@/components/ui/SiteLink";
import type { LaunchTier } from "@/lib/launch-plans";
import { expectations, packages } from "@/lib/directory-orders/shared";

const INCLUDED = [
  "Submitted by hand, to directories matched to your product",
  "Live status and screenshot proof for every submission",
  "No directory fees, and no badges to add to your site",
];

const FOCUS = "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal";

/** Optional directory submission order on the submit page: what's included, what to expect, and how it's paid. */
export function DirectoryAddOn({ value, onChange, launchTier, admin = false, test = false }: {
  value: number;
  onChange: (quantity: number) => void;
  launchTier: LaunchTier;
  admin?: boolean;
  test?: boolean;
}) {
  const chosen = packages.find((p) => p.quantity === value);
  const option = (active: boolean) =>
    `cursor-pointer rounded-xl border transition-colors ${FOCUS} ${active ? "border-signal bg-signal-dim/40" : "border-hairline hover:border-ink-faint"}`;

  return (
    <fieldset className="min-w-0 rounded-[var(--radius-card)] border border-hairline bg-card p-4 sm:p-6 font-sans">
      <legend className="sr-only">Add manual directory submissions</legend>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Add manual directory submissions</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-ink-dim">
            Optional. We submit your product to other directories for you, so more people can find it and link to it.
          </p>
        </div>
        <Link href="/pricing#directories" target="_blank" className="shrink-0 text-sm font-medium text-signal hover:underline">
          See details
        </Link>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {packages.map(({ quantity, price, days }) => {
          const { published, newSite } = expectations[quantity];
          return (
            <label key={quantity} className={`p-4 sm:p-5 ${option(value === quantity)}`}>
              <span className="flex items-start justify-between gap-3">
                <span className="flex items-baseline gap-2">
                  <span className="font-display font-black text-5xl leading-none text-ink">{quantity}</span>
                  <span className="text-sm font-semibold text-ink">directories</span>
                </span>
                <input
                  type="radio"
                  name="directoryCount"
                  value={quantity}
                  aria-label={`${quantity} directories, $${admin ? 0 : price}`}
                  checked={value === quantity}
                  onChange={() => onChange(quantity)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-signal)]"
                />
              </span>
              <span className="mt-2 block text-sm text-ink-dim">
                <strong className="font-semibold text-ink">${admin ? 0 : price}</strong>
                {admin ? ", complimentary for admins" : test ? ", test checkout with no real charge" : ", paid once"}
              </span>
              <span className="mt-4 block divide-y divide-hairline border-t border-hairline text-[13px]">
                <Fact label="All submitted within">{days} business days</Fact>
                <Fact label="Likely to be published">{published}</Fact>
                <Fact label="Likely DR gain for a new site">{newSite}</Fact>
              </span>
            </label>
          );
        })}
        <label className={`flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-ink sm:px-5 md:col-span-2 ${option(value === 0)}`}>
          No thanks, just launch my product
          <input
            type="radio"
            name="directoryCount"
            value={0}
            checked={value === 0}
            onChange={() => onChange(0)}
            className="h-4 w-4 shrink-0 accent-[var(--color-signal)]"
          />
        </label>
      </div>

      {chosen && (
        <p role="status" className="mt-3 rounded-xl border border-signal/30 bg-signal/5 p-4 text-[13px] leading-relaxed text-ink">
          {admin ? (
            <><strong className="font-semibold">Nothing to pay for this order.</strong> After your launch, you&apos;ll check the listing details and start it.</>
          ) : launchTier === 0 ? (
            <><strong className="font-semibold">One payment of ${chosen.price}.</strong> Submit your free launch first. You&apos;ll then check the listing details and pay for the directories.</>
          ) : (
            <><strong className="font-semibold">Two separate payments: ${launchTier}, then ${chosen.price}.</strong> You pay for your launch first. You&apos;ll then check the listing details and pay for the directories.</>
          )}
        </p>
      )}

      <div className="mt-6 grid gap-6 border-t border-hairline pt-5 lg:grid-cols-2 lg:gap-10">
        <div>
          <h3 className="text-sm font-semibold text-ink">Likely Domain Rating (DR) gain</h3>
          <table className="mt-2 w-full text-left text-[13px]">
            <thead>
              <tr className="text-ink-dim">
                <th scope="col" className="py-2 pr-3 font-normal">Your DR today</th>
                {packages.map(({ quantity }) => (
                  <th key={quantity} scope="col" className="py-2 pr-3 font-normal">{quantity} directories</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { start: "0 to 10", key: "newSite" as const },
                { start: "10 to 30", key: "growing" as const },
                { start: "Over 30", key: "established" as const },
              ].map(({ start, key }) => (
                <tr key={key} className="border-t border-hairline">
                  <th scope="row" className="py-2.5 pr-3 font-normal text-ink">{start}</th>
                  {packages.map(({ quantity }) => (
                    <td key={quantity} className="py-2.5 pr-3 font-semibold text-ink">{expectations[quantity][key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">What to expect</h3>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="text-signal" aria-hidden>✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-dim">
            These figures are estimates, not guarantees. Each directory decides what it publishes, and only dofollow links raise DR.
            Allow one to three months for changes to show. DR is Ahrefs&apos; score, not a Google ranking.
          </p>
        </div>
      </div>
    </fieldset>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline justify-between gap-3 py-2.5">
      <span className="text-ink-dim">{label}</span>
      <span className="text-right font-semibold text-ink">{children}</span>
    </span>
  );
}
