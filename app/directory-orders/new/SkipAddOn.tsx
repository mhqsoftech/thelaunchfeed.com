"use client";

import { saveDirectoryChoice } from "@/lib/directory-orders/shared";

/** Skipping here counts as declining, so the dashboard doesn't ask again. */
export default function SkipAddOn({ submissionId }: { submissionId: string }) {
  const href = "/profile?tab=products";
  return (
    <a
      href={href}
      className="text-sm text-ink-dim underline"
      onClick={async (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        await saveDirectoryChoice(submissionId, 0);
        window.location.assign(href);
      }}
    >
      Skip this add-on and view my launch
    </a>
  );
}
