/**
 * The upvote mark: a rocket's nose, one soft shape pointing up. Used wherever
 * upvotes appear, filled, in the text colour. Inside a `.tlf-upvote` button it
 * is an outline until the vote fills it (app/globals.css, "Upvote").
 */
export function UpvoteMark({ className = "size-[1em]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`tlf-upvote-mark shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M8 2.2C10.7 5 12.6 8.8 13.3 13 11.7 11.8 9.9 11.2 8 11.2S4.3 11.8 2.7 13C3.4 8.8 5.3 5 8 2.2Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A read-only upvote count: the mark, then the number. */
export function UpvoteCount({ count, className = "" }: { count: number | string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${className}`}>
      <UpvoteMark />
      {count}
      <span className="sr-only"> upvotes</span>
    </span>
  );
}
