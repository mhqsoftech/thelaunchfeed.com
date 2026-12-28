import Link from "@/components/ui/SiteLink";
import { withLaunchTime } from "@/components/ui/withLaunchTime";
import type { Faq } from "@/lib/seo/facts";

/** Questions for full-width pages: the heading on the left, answers on the right. */
export function WideFaq({ faqs, heading }: { faqs: Faq[]; heading: string }) {
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";
  return (
    <section aria-labelledby="faq-heading" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
      <div>
        <h2 id="faq-heading" className="text-2xl sm:text-[32px] font-semibold tracking-tight leading-tight text-ink">{heading}</h2>
        <p className="mt-3 text-ink-dim">
          Something else? <Link href="/contact" className="font-medium text-signal hover:underline">Contact us</Link>
        </p>
      </div>
      <div className="border-t border-hairline">
        {faqs.map((faq, i) => (
          <details key={faq.q} className="group border-b border-hairline" open={i === 0}>
            <summary className={`flex cursor-pointer list-none items-center justify-between gap-6 py-5 [&::-webkit-details-marker]:hidden ${focus}`}>
              <h3 className="text-base sm:text-lg font-medium">{faq.q}</h3>
              <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-ink-dim transition-transform group-open:rotate-45 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                <path d="M10 4v12M4 10h12" strokeLinecap="round" />
              </svg>
            </summary>
            <p className="max-w-3xl pb-6 pr-8 leading-relaxed text-ink-dim">
              {withLaunchTime(faq.a)}
              {faq.link && <>{" "}<Link href={faq.link.href} className="font-medium text-signal hover:underline">{faq.link.label}</Link></>}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
