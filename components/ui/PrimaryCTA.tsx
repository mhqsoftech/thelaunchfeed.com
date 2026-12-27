import { withLaunchTime } from "@/components/ui/withLaunchTime";
import Link from "@/components/ui/SiteLink";

type Variant = "founder" | "product" | "category" | "generic";

const CONTENT: Record<Variant, { eyebrow: string; heading: string; body: string; ctaLabel: string; ctaHref: string }> = {
  founder: {
    eyebrow: "Ship your own",
    heading: "Building something too?",
    body: "Get your product in front of the same maker audience — weekly leaderboard, verified revenue, permanent backlink.",
    ctaLabel: "Launch your product",
    ctaHref: "/submit",
  },
  product: {
    eyebrow: "Your turn",
    heading: "Launch your product on The Launch Feed",
    body: "Daily 6:00 AM IST drop, community upvotes, verified MRR, and a permanent 360° product page — free to start.",
    ctaLabel: "Launch your product",
    ctaHref: "/submit",
  },
  category: {
    eyebrow: "Get discovered",
    heading: "Building in this space?",
    body: "List your product in this category and get real signal from an audience of engineers, founders, and buyers.",
    ctaLabel: "Launch your product",
    ctaHref: "/submit",
  },
  generic: {
    eyebrow: "Ship. Vote. Rise.",
    heading: "Launch your product",
    body: "A launch board for indie makers, SaaS founders, and dev tools.",
    ctaLabel: "Launch your product",
    ctaHref: "/submit",
  },
};

export default function PrimaryCTA({
  variant = "generic",
  className = "",
}: {
  variant?: Variant;
  className?: string;
}) {
  const c = CONTENT[variant];
  return (
    <section
      aria-labelledby="primary-cta-heading"
      className={`border border-signal/40 bg-signal/5 p-5 sm:p-6 space-y-3 font-mono ${className}`}
    >
      <div className="flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-signal" />
        <span className="text-[10px] uppercase tracking-widest text-signal font-bold">
          {c.eyebrow}
        </span>
      </div>
      <h2
        id="primary-cta-heading"
        className="text-lg sm:text-xl font-bold text-ink uppercase tracking-wide leading-tight"
      >
        {c.heading}
      </h2>
      <p className="text-xs sm:text-sm text-ink-dim font-sans leading-relaxed max-w-2xl">
        {withLaunchTime(c.body)}
      </p>
      {/* Phones: two equal buttons side by side; wider screens: inline. */}
      <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
        <Link
          href={c.ctaHref}
          className="inline-flex h-11 sm:h-10 items-center justify-center rounded-full border border-signal bg-signal px-2.5 sm:px-5 font-sans text-[13px] sm:text-sm font-semibold text-white whitespace-nowrap shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-void"
        >
          {c.ctaLabel}
        </Link>
        <Link
          href="/about"
          className="inline-flex h-11 sm:h-10 items-center justify-center rounded-full border border-hairline bg-card px-2.5 sm:px-5 font-sans text-[13px] sm:text-sm font-medium text-ink whitespace-nowrap transition-colors hover:border-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-void"
        >
          How it works
        </Link>
      </div>
    </section>
  );
}
