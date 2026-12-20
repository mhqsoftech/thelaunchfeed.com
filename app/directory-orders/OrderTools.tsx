"use client";

import { useState } from "react";
import type { DirectoryCatalog } from "./OrderDashboard";
import type { Task } from "@/lib/directory-orders/queries";
import { stages, submitted } from "@/lib/directory-orders/shared";
import { btn, primary, input, textarea, cardPad } from "@/app/admin/ui";

function Site({ site }: { site: DirectoryCatalog[number] }) {
  return <div className="flex justify-between items-center flex-wrap gap-2">
    <div className="min-w-0">
      <strong className="break-all">{site.name} · {site.domain}</strong>
      <p className="text-xs text-ink-dim mt-1">{site.tags} · {site.account ? "Check sign-in" : "No account reported"}</p>
    </div>
    <div className="flex gap-3 text-xs">
      <a href={"https://submitbyhand.com" + site.guide} target="_blank" rel="noreferrer" className="underline">Guide · {site.checked}</a>
      <a href={site.url} target="_blank" rel="noreferrer" className="font-semibold text-signal">Submit ↗</a>
    </div>
  </div>;
}

export function Catalog({ options }: { options: DirectoryCatalog }) {
  const [query, setQuery] = useState("");
  const [guest, setGuest] = useState(false);
  const results = options.filter(row => (!guest || !row.account) && [row.domain, row.name, row.tags].join(" ").toLowerCase().includes(query.toLowerCase()));
  return <section className={cardPad + " space-y-3"}>
    <h2 className="font-bold text-lg">Submission directories · {results.length} of {options.length}</h2>
    <p className="text-ink-dim">These guides report a free option without a mandatory badge. Recheck the current form for product fit and permission to submit on behalf of the owner. Skip paid, reciprocal and founder-only routes.</p>
    <input className={input + " w-full"} placeholder="Search names, domains or categories" aria-label="Search catalog" value={query} onChange={e => setQuery(e.target.value)} />
    <label className="flex gap-2"><input type="checkbox" checked={guest} onChange={e => setGuest(e.target.checked)} /> Hide sites that may need sign-in</label>
    <ul className="divide-y divide-hairline">{results.map(site => <li key={site.domain} className="py-3"><Site site={site} /></li>)}</ul>
  </section>;
}

export function UpdateTask({ options, task, tasks, onSaved }: { options: DirectoryCatalog; task: Task; tasks: Task[]; onSaved: () => void }) {
  const fixed = submitted(task.stage);
  const [domain, setDomain] = useState(task.domain || "");
  const [stage, setStage] = useState(task.stage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const site = options.find(s => s.domain === domain);
  const used = new Set(tasks.filter(t => t.id !== task.id).map(t => t.domain));
  return <form className="space-y-3 bg-surface rounded-lg p-4" onSubmit={async e => {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set("taskId", task.id);
    body.set("version", String(task.version));
    if (site) body.set("domain", site.domain);
    else body.set("custom", "yes");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/directory-orders/" + task.orderId, { method: "PATCH", body });
      if (!res.ok) throw new Error((await res.json()).error);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the update.");
    } finally { setBusy(false); }
  }}>
    <div className="flex flex-wrap gap-2">
      <select className={input + " min-w-0 max-w-full flex-1"} aria-label="Select a directory" disabled={fixed}
        value={site ? domain : domain ? "other" : ""} required onChange={e => setDomain(e.target.value)}>
        <option value="">Choose a directory</option>
        <option value="other">Other verified directory</option>
        {options.filter(s => !used.has(s.domain)).map(s => <option key={s.domain} value={s.domain}>{s.name} · {s.domain}</option>)}
      </select>
      <select name="stage" aria-label="Submission status" className={input} value={stage} onChange={e => setStage(e.target.value as Task["stage"])}>
        {Object.entries(stages).filter(([key]) => !fixed || submitted(key as Task["stage"])).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {site ? <Site site={site} /> : domain && <input className={input + " w-full"} name="domain" placeholder="directory.example" required readOnly={fixed} defaultValue={domain === "other" ? "" : domain} />}
    <textarea name="note" className={textarea + " w-full"} placeholder="Update visible to the customer" aria-label="Customer update" required={stage === "DECLINED" || stage === "BLOCKED"} maxLength={1000} />
    <input type="url" name="listingUrl" className={input + " w-full"} placeholder="Published listing URL, if available" aria-label="Published listing URL" required={stage === "LIVE"} />
    <label className="block">Screenshot · PNG, JPG or WebP up to 4 MB. Redact unrelated private details.
      <input type="file" name="proof" accept="image/png,image/jpeg,image/webp" className="block w-full mt-1 file:cursor-pointer file:rounded file:bg-card file:px-3 file:py-2 file:mr-2" required={submitted(stage) && !fixed} />
    </label>
    <label className="flex gap-2 items-start"><input type="checkbox" name="checked" value="yes" required className="mt-1" />
      I verified this directory accepts the product and allows representative submissions for free without a badge or reciprocal link.
    </label>
    {error && <p className="text-rose-600" role="alert">{error}</p>}
    <button disabled={busy} className={btn + " " + primary}>{busy ? "Saving…" : "Save update"}</button>
  </form>;
}
