"use client";

import { useState } from "react";
import Link from "@/components/ui/SiteLink";
import type { DirectoryReminder } from "@/lib/directory-orders/reminder";
import { orderFormPath, saveDirectoryChoice } from "@/lib/directory-orders/shared";

/** Directory packages picked with a launch and not paid for yet. Declining one closes it for good. */
export function DirectoryReminders({ initial }: { initial: DirectoryReminder[] }) {
  const [reminders, setReminders] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const decline = async (submissionId: string) => {
    setBusy(submissionId);
    setFailed(null);
    if (await saveDirectoryChoice(submissionId, 0)) setReminders((all) => all.filter((r) => r.submissionId !== submissionId));
    else setFailed(submissionId);
    setBusy(null);
  };

  if (!reminders.length) return null;
  return (
    <section aria-label="Unfinished directory orders" className="space-y-3 font-sans">
      {reminders.map(({ submissionId, name, quantity, price }) => (
        <div key={submissionId} className="flex flex-col gap-4 rounded-xl border border-signal/40 bg-signal-dim/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">You chose {quantity} directory submissions. Finish your order.</p>
            <p className="mt-0.5 text-sm text-ink-dim [overflow-wrap:anywhere]">
              For {name}. {price ? `$${price}, paid once.` : "Complimentary for admins."}
            </p>
            {failed === submissionId && <p role="alert" className="mt-1 text-sm text-signal">Couldn&apos;t decline it. Please try again.</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            <Link
              href={orderFormPath(quantity, submissionId)}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-signal px-4 text-sm font-semibold text-white hover:brightness-110 whitespace-nowrap"
            >
              Finish order
            </Link>
            <button
              type="button"
              onClick={() => decline(submissionId)}
              disabled={busy === submissionId}
              aria-label={`Decline ${quantity} directory submissions for ${name}`}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-hairline bg-card px-4 text-sm font-semibold text-ink hover:bg-surface disabled:opacity-60"
            >
              {busy === submissionId ? "Declining…" : "Decline"}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
