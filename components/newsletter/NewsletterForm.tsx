"use client";

import { useId, useState, type FormEvent } from "react";
import { NEWSLETTER_MESSAGES, isNewsletterStatus, type NewsletterStatus } from "@/lib/newsletter-messages";

const ENDPOINT = "/api/newsletter/subscribe";

export default function NewsletterForm({ source }: { source: string }) {
  const id = useId();
  const [status, setStatus] = useState<NewsletterStatus | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    setPending(true);
    try {
      const res = await fetch(ENDPOINT, { method: "POST", body, headers: { Accept: "application/json" } });
      const next = String((await res.json()).status);
      setStatus(isNewsletterStatus(next) ? next : "failed");
    } catch {
      setStatus("failed");
    } finally {
      setPending(false);
    }
  }

  if (status === "sent") return <p role="status" className="text-sm font-medium text-ink">{NEWSLETTER_MESSAGES.sent}</p>;
  return (
    <form action={ENDPOINT} method="post" onSubmit={submit} className="max-w-md">
      <input type="hidden" name="source" value={source} />
      <div aria-hidden className="absolute -left-[9999px]">
        <input type="text" name="company" tabIndex={-1} autoComplete="off" />
      </div>
      <label htmlFor={id} className="sr-only">Email address</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          className="h-11 min-w-0 shrink-0 sm:flex-1 rounded-full border border-hairline bg-void px-4 text-base text-ink placeholder:text-ink-faint focus:border-signal focus:outline-none sm:text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-11 shrink-0 cursor-pointer rounded-full bg-signal px-5 text-sm font-semibold text-on-signal hover:brightness-110 disabled:opacity-60"
        >
          {pending ? "Sending…" : "Get the newsletter"}
        </button>
      </div>
      <p aria-live="polite" className={`mt-2 text-xs ${status ? "text-signal" : "text-ink-faint"}`}>
        {status ? NEWSLETTER_MESSAGES[status] : "One email every Monday. Unsubscribe in one click."}
      </p>
    </form>
  );
}
