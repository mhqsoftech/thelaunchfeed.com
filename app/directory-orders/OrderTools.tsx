"use client";

import { TaskConnection } from "./DirectoryAssistant";
import { useRoutePath } from "@/lib/use-route-path";
import { AssistantTools, RecordTraffic } from "./AssistantTools";
import { useEffect, useRef, useState } from "react";
import type { DirectoryCatalog } from "./OrderDashboard";
import type { Order, Task } from "@/lib/directory-orders/queries";
import { catalogTarget, stages, submitted } from "@/lib/directory-orders/shared";
import { eligibleSites, listingCopy, ready, type Site } from "@/lib/directory-orders/review";
import { btn, primary, secondary, input, textarea, cardPad } from "@/app/admin/ui";

const filters = [
  ["ready", "Ready"], ["screened", "Check form"], ["review", "Needs review"], ["exclude", "Excluded"],
];

function Destination({ site }: { site: Site }) {
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="break-all">{site.name}</strong>
      <span className="text-xs text-ink-dim">{site.domain} · {site.tags}</span>
    </div>
    <p className="text-[13px] text-ink-dim leading-relaxed">{site.reason}</p>
    <div className="flex gap-3 flex-wrap items-center text-xs">
      <a href={site.url} target="_blank" rel="noreferrer" className="font-semibold text-signal">{ready(site) ? "Open submission form" : "Inspect source"} ↗</a>
      {site.source !== site.url && <a href={site.source} target="_blank" rel="noreferrer" className="underline">{site.source.includes("submitbyhand.com/") ? "Third-party guide" : "Evidence"} ↗</a>}
      <a href={"https://" + site.domain} target="_blank" rel="noreferrer" className="underline">Browse listings ↗</a>
      <span className="text-ink-dim">{site.status === "verified" ? "Admin review" : "Checked"} · {site.checked}</span>
    </div>
  </div>;
}

type Change = { onChange: (site: Site) => void };
function Review({ site, onChange, cancel }: Change & { site?: Site; cancel: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(data: object) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/directory-orders/catalog", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      onChange(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save review."); }
    finally { setBusy(false); }
  }
  return <form className="space-y-3 rounded-xl bg-surface p-4" onSubmit={e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void save({ ...Object.fromEntries(data), free: data.has("free"), representative: data.has("representative"), quality: data.has("quality") });
  }}>
    <strong>{site ? "Recheck " + site.name : "Verify a new directory"}</strong>
    <p className="text-xs text-ink-dim">Use permanent public links on the same domain. Leave out query strings, customer data and sign-in tokens.</p>
    <div className="grid sm:grid-cols-2 gap-3">
      <label>Name<input name="name" defaultValue={site?.name} required minLength={2} maxLength={100} className={input + " w-full"} /></label>
      <label>Domain<input name="domain" placeholder="directory.com" defaultValue={site?.domain} readOnly={!!site} required className={input + " w-full"} /></label>
      <label>Submission URL<input name="url" type="url" defaultValue={site?.url} required className={input + " w-full"} /></label>
      <label>Policy or form evidence URL<input name="source" type="url" defaultValue={site?.source.includes("submitbyhand.com/") ? site.url : site?.source} required className={input + " w-full"} /></label>
    </div>
    <label className="block">Audience tags<input name="tags" required defaultValue={site?.tags} maxLength={120} placeholder="saas developer analytics" className={input + " w-full"} /></label>
    <label className="block">Evidence and product fit<textarea className={textarea + " w-full"} name="reason" required minLength={15} maxLength={500} placeholder="Where are the rules stated? Who will use this listing?" /></label>
    {[
      ["free", "Free through submission and retention. No link, badge, vote, or other exchange required."],
      ["representative", "The directory accepts authorized representatives or public nominations."],
      ["quality", "I checked recent, useful product listings, relevant categories and editorial review."],
    ].map(([name, label]) => <label key={name} className="flex items-start gap-2"><input className="mt-1" type="checkbox" required name={name} />{label}</label>)}
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={btn + " " + primary} disabled={busy}>Approve for 60 days</button>
      {site && ready(site) && <button type="button" disabled={busy} className={btn + " " + secondary} onClick={() => save({ suspend: site.domain })}>Remove from ready list</button>}
      <button type="button" className={btn} disabled={busy} onClick={cancel}>Cancel</button>
    </div>
  </form>;
}

export function Catalog({ options, onChange }: Change & { options: DirectoryCatalog }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ready");
  const [editing, setEditing] = useState("");
  const [message, setMessage] = useState("");
  const [limit, setLimit] = useState(15);
  const [leads, setLeads] = useState<Pick<Site, "domain" | "name" | "url">[]>();
  const [loadError, setLoadError] = useState(false);
  async function loadLeads() {
    setLoadError(false);
    try {
      const res = await fetch("/api/directory-orders/catalog", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setLeads(await res.json());
    } catch { setLoadError(true); }
  }
  const known = new Set(options.map(s => s.domain));
  const prospects = leads?.filter(s => !known.has(s.domain)) ?? [];
  const research = filter === "research";
  const count = options.filter(ready).length;
  const group = (site: Site) => ready(site) ? "ready" : site.status;
  const pool: DirectoryCatalog = research ? prospects.map(s => ({
    ...s, tags: "", source: s.url, reason: "", checked: "", status: "research",
  })) : options;
  const results = pool.filter(row => group(row) === filter &&
    [row.domain, row.name, row.tags, row.reason].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function changed(site: Site) {
    onChange(site);
    setEditing("");
    setLimit(15);
    setFilter(group(site));
    setQuery("");
    setMessage(site.name + (ready(site) ? " added to the ready list." : " removed from active use."));
  }
  return <section className={cardPad + " space-y-4"}>
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div><h2 className="font-semibold text-lg">Directory library · {options.length}</h2>
        <p className="text-xs text-ink-dim">{count} of {catalogTarget} badge-free destinations ready before product matching</p></div>
      <button className={btn + " " + primary} onClick={() => setEditing("+")}>+ Verify directory</button>
    </div>
    <p className="text-ink-dim">Only ready directories can be assigned. Sites in “Check form” have promising free routes with a policy question still open. Recheck the final requirements before each submission.</p>
    {count < 110 && <p className="bg-signal/10 p-3 rounded-xl">{count} ready before matching. {count < 50 ? "Neither package has enough verified destinations." : "The 110 package needs more verified destinations."} Check product fit before accepting orders.</p>}
    {message && <p role="status">{message}</p>}
    {editing === "+" && <Review onChange={changed} cancel={() => setEditing("")} />}
    <div className="flex flex-wrap gap-1 bg-surface p-1 rounded-xl">
      <button aria-pressed={research} className="px-3 py-2 text-xs rounded-lg aria-pressed:bg-card aria-pressed:text-signal font-semibold"
        onClick={() => {
          setLimit(15); setQuery(""); setFilter("research"); setEditing(""); setMessage("");
          if (!leads) void loadLeads();
        }}>Research leads{leads && " · " + prospects.length}</button>
      {filters.map(([key,label]) => <button key={key} aria-pressed={key === filter} className="px-3 py-2 text-xs rounded-lg aria-pressed:bg-card aria-pressed:text-signal font-semibold"
        onClick={() => { setLimit(15); setQuery(""); setFilter(key); setEditing(""); setMessage(""); }}>{label} · {options.filter(s => group(s) === key).length}</button>)}
    </div>
    {research && <div className="rounded-xl bg-surface p-3 text-xs leading-relaxed space-y-1">
      <p>These leads come from a <a className="underline" href="https://submitmystartup.com/bundles/free-startup-directories-no-badge/" target="_blank" rel="noreferrer">third-party no-badge list</a>. They are outside the ready count. Check the directory’s current rules and listings before approval.</p>
      {loadError ? <button onClick={loadLeads} className="font-semibold text-signal">Unable to load leads. Retry →</button> : !leads && <p role="status">Loading leads…</p>}
    </div>}
    <input className={input + " w-full"} placeholder="Search within this group" aria-label="Search catalog" value={query} onChange={e => { setQuery(e.target.value); setLimit(15); }} />
    <ul className="divide-y divide-hairline">{results.slice(0,limit).map(site => <li key={site.domain} className="py-4 space-y-3">
      {research ? <div className="flex flex-wrap items-center gap-2">
        <strong>{site.name}</strong><span className="text-xs text-ink-dim break-all">{site.domain}</span>
        <a className="ml-auto text-signal text-xs font-semibold" href={site.url} target="_blank" rel="noreferrer">Inspect page ↗</a>
      </div> : <Destination site={site} />}
      {editing === site.domain ? <Review site={site} onChange={changed} cancel={() => setEditing("")} />
        : site.status !== "exclude" && <button className="text-xs underline" onClick={() => setEditing(site.domain)}>Review eligibility</button>}
    </li>)}</ul>
    {results.length > limit && <button className={btn + " " + secondary} onClick={() => setLimit(limit + 15)}>Show more · {results.length - limit} remaining</button>}
    {!results.length && (!research || leads) && <p>No matching directories in this group.</p>}
  </section>;
}

function CopyFields({ order }: { order: Order }) {
  const [message, setMessage] = useState("");
  const [fallback, setFallback] = useState("");
  return <div className="space-y-2">
    <p className="text-xs font-semibold">Copy listing fields</p>
    <div className="flex gap-1.5 flex-wrap">{listingCopy(order).map(([label, value]) =>
      <button key={label} type="button" className="rounded-lg border border-hairline px-2.5 py-1.5 bg-card hover:text-signal text-xs" title={value} onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setMessage(label + " copied · " + value.length + " characters");
          setFallback("");
        } catch {
          setMessage("Copy the selected text manually.");
          setFallback(value);
        }
      }}>{label}</button>)}</div>
    <p role="status" className="text-xs text-ink-dim">{message}</p>
    {fallback && <textarea key={fallback} aria-label="Copy text" readOnly autoFocus onFocus={e => e.target.select()} className={textarea + " w-full"} value={fallback} />}
  </div>;
}

export function UpdateTask({ options, task, order, onSaved, hasNext }: { options: DirectoryCatalog; task: Task; order: Order; hasNext: boolean; onSaved: (advance: boolean) => void }) {
  const inDashboard = useRoutePath() === "/admin";
  const fixed = submitted(task.stage);
  const [domain, setDomain] = useState(task.domain || "");
  const [stage, setStage] = useState(task.stage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const site = options.find(s => s.domain === domain);
  const [enabled, setEnabled] = useState(false);
  const [variant, selectDescription] = useState("");
  const available = eligibleSites(options, order, task.id).filter(s=>!order.prior.includes(s.domain));
  const eligible = !fixed && !!site && available.some(s=>s.domain===domain);
  const binding = inDashboard && eligible && enabled ? JSON.stringify({ orderId:order.id, taskId:task.id, version:task.version,domain,variant }) : undefined;
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  function attach(image?: File) {
    if (!file.current) return;
    setPreview("");
    setError("");
    if (!image || !["image/png","image/jpeg","image/webp"].includes(image.type) || image.size > 4_000_000) {
      file.current.value = "";
      if (image) setError("Choose a PNG, JPEG or WebP up to 4 MB.");
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(image);
    file.current.files = transfer.files;
    setPreview(URL.createObjectURL(image));
    if (!fixed && !submitted(stage)) setStage("SUBMITTED");
  }
  return <form data-directory-assistant={busy ? undefined : binding} className="space-y-3 bg-surface rounded-lg p-4" onPaste={e => {
    const image = Array.from(e.clipboardData.files).find(f => f.type.startsWith("image/"));
    if (image) { e.preventDefault(); attach(image); }
  }} onSubmit={async e => {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set("taskId", task.id);
    body.set("version", String(task.version));
    body.set("domain", domain);
    const advance = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "next";
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/directory-orders/" + task.orderId, { method: "PATCH", body });
      if (!res.ok) throw new Error((await res.json()).error);
      onSaved(advance);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the update.");
    } finally { setBusy(false); }
  }}>
    {!fixed && <>
      <div className="flex items-center justify-between gap-2 flex-wrap"><strong>Submission {task.position} of {order.quantity}</strong><span className="text-ink-dim text-xs">{available.length} unused · best tag matches first</span></div>
      {!!order.prior.length && <details className="text-xs text-ink-dim"><summary className="cursor-pointer">{order.prior.length} previously used or reserved for this product</summary>{order.prior.join(", ")}</details>}
      {order.listing?.exclusions && <p className="text-sm break-words"><strong>Skip</strong> · {order.listing.exclusions}</p>}
      {!available.length && <p className="text-sm">Use Review directories above to verify more eligible sites.</p>}
    </>}
    <div className="flex flex-wrap gap-2">
      <select className={input + " min-w-0 max-w-full flex-1"} aria-label="Select a directory" disabled={fixed}
        value={domain} required onChange={e => { setDomain(e.target.value); setEnabled(false); selectDescription(""); attach(); setStage(task.stage); }}>
        <option value="">Choose a directory</option>
        {task.domain && !available.some(s => s.domain === task.domain) && <option value={task.domain}>{task.domain} · previous match</option>}
        {available.map(s => <option key={s.domain} value={s.domain}>{s.name} · {s.domain}</option>)}
      </select>
      <select name="stage" aria-label="Submission status" className={input} value={stage} onChange={e => setStage(e.target.value as Task["stage"])}>
        {Object.entries(stages).filter(([key]) => !fixed || submitted(key as Task["stage"])).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {inDashboard && !fixed && <TaskConnection key={domain} url={eligible ? site.url : undefined} enabled={enabled && eligible} onChange={setEnabled} />}
    {site && <Destination site={site} />}
    {eligible && domain === "toolfitr.com" && <p className="rounded-lg p-3 bg-signal/10 text-xs leading-relaxed">Toolfitr opens an email draft. Send it through your authorized submission mailbox, then upload redacted proof from Sent. A draft alone does not count.</p>}
    {eligible && <>
      <AssistantTools key={domain} task={task} order={order} domain={domain} selectDescription={selectDescription} />
    </>}
    {!fixed && <CopyFields order={order} />}
    {task.stage==="LIVE" && !order.test && <RecordTraffic order={order} task={task} />}
    <textarea name="note" className={textarea + " w-full"} placeholder="Update visible to the customer" aria-label="Customer update" required={stage === "DECLINED" || stage === "BLOCKED"} maxLength={1000} />
    <input type="url" name="listingUrl" className={input + " w-full"} placeholder="Published listing URL, if available" aria-label="Published listing URL" required={stage === "LIVE"} />
    <label className="block">Paste a screenshot here or choose a file · PNG, JPG or WebP up to 4 MB. Redact private details.
      <input ref={file} type="file" onChange={e => attach(e.currentTarget.files?.[0])} name="proof" accept="image/png,image/jpeg,image/webp" className="block w-full mt-1 file:cursor-pointer file:rounded file:bg-card file:px-3 file:py-2 file:mr-2" required={submitted(stage) && !fixed} />
    </label>
    {preview && <div className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preview} alt="Review proof before saving" className="max-h-48 rounded-lg object-contain" />
      <button type="button" className="underline text-xs" onClick={() => { attach(); if (!fixed) setStage(task.stage); }}>Remove screenshot</button>
    </div>}
    <label className="flex gap-2 items-start"><input key={domain} type="checkbox" name="checked" value="yes" required className="mt-1" />
      {fixed ? "I verified this status update for the existing submission." : "I checked the live form, product fit and exclusions. Client submissions are free and no link, badge or exchange is required anywhere."}
    </label>
    {error && <p className="text-rose-600" role="alert">{error}</p>}
    <div className="flex gap-2 flex-wrap">
      <button disabled={busy} className={btn + " " + (hasNext ? secondary : primary)}>{busy ? "Saving…" : "Save update"}</button>
      {hasNext && <button value="next" disabled={busy} className={btn + " " + primary}>Save and next →</button>}
    </div>
  </form>;
}
