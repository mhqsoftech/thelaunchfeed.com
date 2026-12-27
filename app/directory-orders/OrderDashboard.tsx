"use client";

import Link from "@/components/ui/SiteLink";
import { useEffect, useMemo, useState } from "react";
import { Brief, FooterAccess, Completion, Controls, useSettings } from "./OrderControls";
import { catalogTarget, dueDate, pausedMessage, packages, orderFormPath, stages, submitted, submissionDue } from "@/lib/directory-orders/shared";
import type { Order, Task } from "@/lib/directory-orders/queries";
import { btn, primary, secondary, cardPad, pill, input, notice } from "@/app/admin/ui";
import { workload } from "@/lib/directory-orders/progress";
import { WorkProgress } from "./WorkProgress";
import { eligibleSites, ready } from "@/lib/directory-orders/review";
import { DirectoryPerformance } from "./AssistantTools";
import { AssistantPanel } from "./DirectoryAssistant";
import { Catalog, UpdateTask } from "./OrderTools";

type Summary = Pick<Order, "test" | "id" | "name" | "amountCents" | "createdAt" | "paidAt" | "quantity" | "status"> & { working?: number; blocked?: number; _count: { tasks: number } };
const api = "/api/directory-orders";
const when = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function progress(order: Summary) {
  if (order.status !== "PAID") return order.status === "PENDING" ? "Awaiting payment" : order.status;
  return order._count.tasks + " / " + order.quantity + " submitted";
}

export type DirectoryCatalog = typeof import("@/lib/directory-orders/catalog.json");
type Props = { catalog: DirectoryCatalog; admin?: boolean; orderId?: string; cancelled?: boolean; canEdit?: boolean };

export default function OrderDashboard({ catalog: sites, admin = false, orderId, cancelled, canEdit }: Props) {
  const settings = useSettings();
  const [reviews, setReviews] = useState<DirectoryCatalog>([]);
  const [reviewing, setReviewing] = useState(false);
  const updateCatalog = (site: DirectoryCatalog[number]) => setReviews(old => [...old.filter(s => s.domain !== site.domain), site]);
  const options = useMemo(() => Array.from(new Map([...sites, ...reviews].map(s => [s.domain, s])).values())
    .sort((a, b) => a.name.localeCompare(b.name)), [sites, reviews]);
  const capacity = options.filter(ready).length;
  const [adminSelection, setSelected] = useState<string | undefined>(() => {
    if (!admin || typeof window === "undefined") return;
    return new URLSearchParams(window.location.search).get("directoryOrder") || undefined;
  });
  const selected = admin ? adminSelection : orderId;
  const [now, setNow] = useState(() => new Date());
  const [orders, setOrders] = useState<Summary[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState(admin ? "deadline" : "recent");
  const [metrics, showMetrics] = useState(false);
  const [catalog, showCatalog] = useState(false);
  useEffect(() => {
    if (selected || catalog) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const res = await fetch(api + (admin ? "?admin=1" : ""), { signal: controller.signal });
        if (!res.ok) throw new Error();
        setOrders(await res.json());
        setNow(new Date());
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("Unable to refresh orders. Check your sign-in.");
      }
    }
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 10000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [selected, admin, catalog]);

  const assistant = admin ? <AssistantPanel /> : canEdit ? <a className={btn + " " + secondary} href={selected ? "/admin?directoryOrder=" + encodeURIComponent(selected) + "#orders" : "/admin#orders"} target="_blank" rel="noreferrer">Use Directory Assistant in Admin ↗</a> : null;
  if (selected) return (
    <div className="space-y-4">
      {admin
        ? <button className={btn + " " + secondary} onClick={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete("directoryOrder");
          window.history.replaceState(window.history.state, "", url);
          setSelected(undefined);
        }}>← All orders</button>
        : <Link className="inline-block mb-3 text-sm text-signal font-semibold" href="/directory-orders">← My orders</Link>}
      {(admin || canEdit) && <>
        <button className={btn + " " + secondary + " ml-2"} aria-expanded={reviewing} onClick={() => setReviewing(!reviewing)}>{reviewing ? "Close library" : "Review directories · " + capacity + " ready"}</button>
        {reviewing && <Catalog options={options} onChange={updateCatalog} />}
      </>}
      {assistant}
      <OrderView options={options} key={selected} id={selected} edit={!!(admin || canEdit)} cancelled={cancelled} />
    </div>
  );
  const ongoing = (o: Summary) => o.status === "PAID" && o._count.tasks < o.quantity;
  const deadline = (o: Summary) => ongoing(o) && o.paidAt ? dueDate(o.paidAt, o.quantity).getTime() : Infinity;
  const urgent = (o: Summary) => {
    if (!ongoing(o) || !o.paidAt) return false;
    const plan = workload(o.paidAt, o.quantity, o._count.tasks, now);
    return !!o.blocked || plan.overdue || plan.dueToday;
  };
  const visible = orders?.filter(o => {
    if (!(o.name + " " + o.id).toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === "urgent") return urgent(o);
    if (filter === "active") return ongoing(o);
    if (filter === "complete") return o.status === "PAID" && !ongoing(o);
    if (filter === "test") return o.test;
    return true;
  });
  if (sort === "deadline") visible?.sort((a, b) => deadline(a) - deadline(b));
  const active = orders?.filter(ongoing) ?? [];
  const completed = orders?.filter(o => o.status === "PAID" && o._count.tasks === o.quantity).length ?? 0;
  return (
    <div className="space-y-6 text-sm text-ink">
      {assistant}
      <section className="relative isolate overflow-hidden rounded-2xl border border-hairline bg-card shadow-card p-5 sm:p-7">
        <div aria-hidden="true" className="absolute -z-10 inset-y-0 right-0 w-2/3 text-signal-bright opacity-30"
          style={{ backgroundImage: "radial-gradient(currentColor 1.25px, transparent 1.5px)", backgroundSize: "9px 9px", maskImage: "radial-gradient(ellipse at top right, black, transparent 70%)" }} />
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-semibold tracking-tight">{admin ? "Order queue" : "Your submissions"}</h2>
          <div className="flex gap-2 flex-wrap">
            {admin && <button className={btn + " " + secondary} onClick={() => showMetrics(!metrics)}>{metrics ? "Hide results" : "Directory results"}</button>}
            {admin && <button className={btn + " " + secondary} onClick={() => showCatalog(!catalog)}>{catalog ? "← Order queue" : "Browse directories"}</button>}
            {settings.settings?.paused === false && <Link className="inline-flex items-center rounded-full py-2.5 px-4 font-semibold text-[13px] bg-signal text-on-signal hover:brightness-110" href="/pricing#directories">+ New order</Link>}
          </div>
        </div>
        <dl className={"grid mt-6 gap-4 " + (admin ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
          {([["Active orders", active.length], ["Left to submit", active.reduce((sum, o) => sum + o.quantity - o._count.tasks, 0)], ...(admin ? [["Need attention", active.filter(urgent).length] as const] : []), ["Completed", completed]] as const).map(([label, n], i) => (
            <div key={label} className="flex flex-col-reverse justify-end gap-1">
              <dt className="text-xs sm:text-sm text-ink-dim">{label}</dt>
              <dd className={`text-3xl sm:text-4xl tracking-tight tabular-nums font-semibold ${i === 1 ? "text-signal" : ""}`}>{orders ? n : "–"}</dd>
            </div>
          ))}
        </dl>
        {admin && !!active.length && <div className="flex flex-wrap gap-3 mt-5 items-center justify-between text-xs">
          <span className="text-ink-dim">{active.reduce((sum,o) => sum + (o.working ?? 0),0)} in progress · {active.reduce((sum,o) => sum + (o.blocked ?? 0),0)} blocked · Queue refreshes every 10s</span>
          <button className="text-signal font-semibold" onClick={() => { setQuery(""); setFilter("urgent"); showCatalog(false); }}>Review blocked or due orders →</button>
        </div>}
        {admin && !catalog && <button className="w-full text-left mt-5 pt-4 border-t border-hairline space-y-2" onClick={() => showCatalog(true)}>
          <span className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
            <span>Badge-free directories · {capacity} / {catalogTarget} ready</span>
            <span className="text-signal text-xs">Review library →</span>
          </span>
          <span className="block h-1.5 bg-raised rounded-full overflow-hidden"><span className="block h-full bg-signal rounded-full" style={{width: Math.min(100,capacity / catalogTarget * 100) + "%"}} /></span>
          <span className="block text-xs text-ink-dim">
            {capacity < catalogTarget ? (catalogTarget - capacity) + " more to reach the library target. " : "Library target reached. "}
            {capacity < 50 ? "Neither package has enough destinations." : capacity < 110 ? "The 110 package needs more destinations." : "Check eligibility for each product."}
          </span>
        </button>}
        {settings.settings?.paused && <p role="status" className="mt-5 font-medium text-signal">{pausedMessage}</p>}
        {!admin && settings.error && <p role="alert">{settings.error}</p>}
      </section>
      {admin && <Controls state={settings} />}
      {metrics && admin && <DirectoryPerformance />}
      {catalog ? <Catalog options={options} onChange={updateCatalog} /> : <>
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight">Orders <span className="font-mono text-sm text-ink-dim">{visible?.length}</span></h2>
          <input aria-label="Find order" className={input + " w-full sm:w-72 !rounded-full !px-4 !bg-card"} placeholder="Search product or order ID" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <div className="flex flex-wrap gap-1 bg-surface p-1 rounded-2xl" aria-label="Order filters" role="group">
            {[["all", "All"], ["active", "In progress"], ...(admin ? [["urgent", "Needs attention"]] : []), ["complete", "Completed"], ["test", "Test orders"]].map(([key, label]) =>
              <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}
                className="px-3 py-2 text-xs font-semibold rounded-xl text-ink-dim aria-pressed:bg-card aria-pressed:text-signal aria-pressed:shadow-card">{label}</button>)}
          </div>
          <select aria-label="Sort orders" className={input} value={sort} onChange={e => setSort(e.target.value)}>
            <option value="deadline">Due soonest</option><option value="recent">Newest first</option>
          </select>
        </div>
        {error && <p role="alert">{error}</p>}
        {!orders && !error && <p>Loading orders…</p>}
        {visible?.length === 0 && <div className="py-10 px-5 bg-card rounded-2xl border border-dashed border-hairline text-center">
          <p className="text-lg font-semibold">{query || filter !== "all" ? "No matching orders" : "No orders yet"}</p>
          <p className="mt-1 text-ink-dim">{query || filter !== "all" ? "Try a different filter, product or order ID." : "Your directory progress and screenshot proof will appear here."}</p>
        </div>}
        <div className="space-y-3">{visible?.map(o => {
          const complete = o.status === "PAID" && o._count.tasks === o.quantity;
          const plan = ongoing(o) && o.paidAt ? workload(o.paidAt, o.quantity, o._count.tasks, now) : null;
          const body = <>
            <span className="hidden sm:grid size-12 shrink-0 place-items-center rounded-xl bg-surface font-display text-2xl font-bold">{o.name.slice(0,2).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold break-words group-hover:text-signal">{o.name}</h3>
                {o.test && <span className={pill("warn")}>Test order</span>}
                {admin && !!o.blocked && <span className={pill("warn")}>{o.blocked} blocked</span>}
                {plan?.dueToday && <span className={pill("signal")}>Due today</span>}
                {plan?.overdue && <span className={pill("bad")}>Overdue</span>}
              </div>
              <p className="mt-1 text-xs text-ink-dim">{o.quantity} directories · {o.amountCents ? "$" + o.amountCents / 100 + " USD" : "Complimentary"} · {o.paidAt && !complete ? "Due " + submissionDue(o.paidAt, o.quantity) : when(o.createdAt)}</p>
            </div>
            <div className="w-full sm:w-56 space-y-2 tabular-nums">
              <div className="flex justify-between items-center gap-2">
                <span className={complete ? "text-verified" : "font-medium"}>{progress(o)}</span>
                {o.status === "PAID" && <span className="text-xs font-mono">{Math.floor(o._count.tasks / o.quantity * 100)}%</span>}
              </div>
              <div className="bg-raised h-1.5 rounded-full"><div className={`h-full rounded-full ${complete ? "bg-verified" : "bg-signal"}`} style={{ width: o._count.tasks / o.quantity * 100 + "%" }} /></div>
              {admin && plan && <p className="text-xs text-ink-dim">{plan.remaining} left · {plan.overdue ? "Past deadline" : plan.daily + " per business day"}</p>}
            </div>
            <span aria-hidden="true" className="hidden sm:block pl-2 text-xl group-hover:text-signal">→</span>
          </>;
          const style = cardPad + " group w-full flex flex-wrap justify-between gap-4 items-center text-left hover:border-signal/50 hover:shadow-lift transition-all cursor-pointer";
          return admin ? <button key={o.id} onClick={() => setSelected(o.id)} className={style}>{body}</button>
            : <Link key={o.id} href={"/directory-orders?order=" + o.id} className={style}>{body}</Link>;
        })}</div>
        {settings.settings?.paused === false && !query && <div className="grid sm:grid-cols-2 gap-4">
          {packages.map(p => <Link key={p.quantity} href={orderFormPath(p.quantity)} className="rounded-xl p-5 bg-surface border border-hairline hover:border-signal/50">
            <span className="flex justify-between gap-3 font-semibold text-base">{p.quantity} manual submissions <span className="text-signal">${p.price} ↗</span></span>
            <p className="mt-2 text-ink-dim text-[13px]">Within {p.days} business days · Screenshot proof</p>
            {(admin || canEdit) && <p className="mt-2 font-medium text-verified">Complimentary for admins · $0</p>}
          </Link>)}
        </div>}
      </>}
    </div>
  );
}

function OrderView({ options, id, edit, cancelled }: { options: DirectoryCatalog; id: string; edit: boolean; cancelled?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [opened, setOpened] = useState("");
  const [page, setPage] = useState(0);
  const [timeline, showTimeline] = useState(!edit);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const url = api + "/" + encodeURIComponent(id);
    let since = "";
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        if (document.hidden && since) return;
        const res = await fetch(url + (since ? "?since=" + encodeURIComponent(since) : ""), { signal });
        if (!res.ok) throw new Error("Order unavailable. Check your sign-in.");
        setNow(new Date());
        if (res.status !== 204) {
          const next: Order = await res.json();
          if (next.status === "PENDING" && (!cancelled || reload > 0) && attempts++ < 5) {
            const verify = await fetch(url, { method: "POST", signal });
            if (!verify.ok) throw new Error("Unable to check payment. Try refreshing.");
            const confirmed = await fetch(url, { signal });
            if (!confirmed.ok) throw new Error("Order unavailable.");
            setOrder(await confirmed.json());
          } else {
            since = next.updatedAt;
            setOrder(next);
          }
        }
        setError("");
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Could not refresh.");
      } finally {
        if (!signal.aborted) timer = setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, cancelled, reload]);

  const refresh = () => setReload(n => n + 1);
  if (!order) return <p>{error || "Loading submission timeline…"}</p>;
  const done = order.tasks.filter(t => submitted(t.stage)).length;
  const remaining = order.quantity - done;
  const available = edit ? eligibleSites(options, order, "").filter(s => !order.prior.includes(s.domain)).length : 0;
  const filtered = order.tasks.filter(t => (!stage || stage === t.stage || (stage === "done" && submitted(t.stage))) && (t.domain || "Awaiting match").toLowerCase().includes(query.toLowerCase()));
  const size = 12;
  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / size) - 1));
  const rows = edit ? filtered.slice(current * size, current * size + size) : filtered;
  const pending = filtered.filter(t => t.stage === "QUEUED" || t.stage === "WORKING");
  const position = order.tasks.find(row => row.id === opened)?.position ?? 0;
  const next = pending.find(t => t.position > position) ?? pending.find(t => t.id !== opened);
  function jump(taskId: string, list = filtered) {
    setPage(Math.max(0, Math.floor(list.findIndex(task => task.id === taskId) / size)));
    setOpened(taskId);
    requestAnimationFrame(() => document.getElementById("directory-task-" + taskId)?.focus());
  }
  const events = order.tasks.flatMap(t => t.events).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="space-y-4 text-sm">
      {error && <p role="alert" className={notice("bad")}>{error}</p>}
      <section className="bg-card border border-hairline rounded-2xl p-5 sm:p-7 shadow-card">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <span className={pill("signal")}>{order.amountCents ? "$" + order.amountCents / 100 + (order.test ? " · Dodo test" : " USD") : "Admin · Complimentary $0"}</span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight break-words my-2">{order.name}</h2>
            <a className="text-ink-dim text-sm hover:text-signal break-all" href={order.websiteUrl} target="_blank" rel="noreferrer">{order.websiteUrl} ↗</a>
          </div>
          {!edit && order.status === "PAID" && <div className="size-20 sm:size-24 rounded-full p-2 shrink-0"
            style={{ background: `conic-gradient(var(--color-${remaining ? "signal" : "verified"}) ${done / order.quantity * 100}%, var(--color-raised) 0)` }}>
            <div className="rounded-full size-full bg-card grid place-items-center font-mono font-semibold text-lg">{Math.floor(done / order.quantity * 100)}%</div>
          </div>}
        </div>
        {edit && order.status === "PAID" && <WorkProgress order={order} now={now} available={available} filter={timeline ? "" : stage}
          select={key => { setPage(0); setQuery(""); setStage(key); showTimeline(false); }} />}
        {!edit && order.status === "PAID" && order.paidAt && <>
          <div className="flex justify-between items-baseline flex-wrap gap-2 mt-6 pt-5 border-t border-hairline">
            <strong aria-live="polite" className="font-semibold text-lg">{done} of {order.quantity} submitted</strong>
            <span className="text-ink-dim">{remaining ? "Submit by " + submissionDue(order.paidAt, order.quantity) : "Submissions complete"}</span>
          </div>
          <div className="flex gap-px mt-3" aria-hidden="true">
            {order.tasks.map(t => <span key={t.id} className={`h-5 flex-1 rounded-sm ${submitted(t.stage) ? "bg-verified" : t.stage === "WORKING" ? "bg-signal" : t.stage === "BLOCKED" ? "bg-amber-500" : "bg-raised"}`} />)}
          </div>
          <div className="mt-3 flex gap-x-4 gap-y-1 flex-wrap text-xs text-ink-dim">
            <span>Queued · {order.tasks.filter(t => t.stage === "QUEUED").length}</span>
            <span className="text-signal">In progress · {order.tasks.filter(t => t.stage === "WORKING").length}</span>
            <span>Blocked · {order.tasks.filter(t => t.stage === "BLOCKED").length}</span>
            <span className="text-verified">Submitted · {done}</span>
          </div>
        </>}
      </section>
      {order.quantity === 110 && order.status === "PAID" && !remaining && <div className="rounded-xl bg-verified/5 p-4 flex items-center justify-between flex-wrap gap-3">
        <div><strong>Submission report</strong>
          <p className="text-xs text-ink-dim mt-1">All 110 directories, recorded dates, statuses and private screenshot links.</p></div>
        <a className={btn + " " + secondary} download href={api + "/" + encodeURIComponent(id) + "/report"}>Download CSV ↓</a>
      </div>}
      <FooterAccess order={order} complete={!remaining} edit={edit} />
      <Brief order={order} />
      {edit && order.status === "PAID" && !remaining && <Completion order={order} refresh={refresh} />}
      {order.status !== "PAID" ? <div className={cardPad + " space-y-3"}>
        {order.status === "PENDING" ? <>
          <p>{cancelled ? "Checkout cancelled. No submissions have started." : "Awaiting payment confirmation. Work starts after payment clears."}</p>
          <button className={btn + " " + secondary} onClick={refresh}>Refresh payment</button>
          <Link href={orderFormPath(order.quantity)} className="ml-3 text-signal">New checkout</Link>
        </> : <p>Payment status · {order.status}</p>}
      </div> : <>
        <div className="flex gap-2 flex-wrap items-center">
          <button className={btn + " " + (timeline ? secondary : primary)} onClick={() => showTimeline(false)}>Directories ({order.quantity})</button>
          <button className={btn + " " + (timeline ? primary : secondary)} onClick={() => showTimeline(true)}>Timeline ({events.length + 1})</button>
          <span className="sm:ml-auto text-xs text-ink-dim">Updates every 5 seconds</span>
        </div>
        {timeline ? <ol className={cardPad + " space-y-6"}>
          {events.map(event => <li key={event.id}><Activity event={event} /></li>)}
          <li className="border-l-2 border-signal pl-4"><strong>{order.amountCents ? "Payment confirmed" : "Complimentary order started"}</strong> · {when(order.paidAt!)}
            <p>{order.quantity} submissions queued for directory matching.</p>
          </li>
        </ol> : <>
          <div className="flex gap-2 flex-wrap">
            {edit && next && <button className={btn + " " + primary} onClick={() => jump(next.id)}>Work on #{next.position} →</button>}
            <input className={input + " flex-1 min-w-32"} aria-label="Search directories" placeholder="Search domains" value={query} onChange={e => { setPage(0); setQuery(e.target.value); }} />
            <select className={input} aria-label="Filter status" value={stage} onChange={e => { setPage(0); setStage(e.target.value); }}>
              <option value="">All statuses</option>
              {edit && <option value="done">All submitted ({done})</option>}
              {Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label} ({order.tasks.filter(t => t.stage === key).length})</option>)}
            </select>
          </div>
          {edit && <div className="flex flex-wrap items-center gap-3 text-xs text-ink-dim">
            <span>{rows.length ? (current * size + 1) + "–" + (current * size + rows.length) : 0} of {filtered.length} directories</span>
            {(stage || query) && <button className="text-signal font-semibold" onClick={() => { setPage(0); setQuery(""); setStage(""); }}>Clear filters</button>}
            {filtered.length > size && <div className="ml-auto flex gap-2">
              <button className={btn + " " + secondary} disabled={!current} onClick={() => setPage(current - 1)}>← Previous</button>
              <button className={btn + " " + secondary} disabled={(current + 1) * size >= filtered.length} onClick={() => setPage(current + 1)}>Next →</button>
            </div>}
          </div>}
          <div className="divide-y divide-hairline border border-hairline rounded-xl bg-card">
            {filtered.length === 0 && <p className="p-4">No matching directories.</p>}
            {rows.map(task => {
              const proof = task.events.find(e => e.hasProof && e.domain === task.domain && (!submitted(task.stage) || submitted(e.stage)));
              return <div key={task.id} id={"directory-task-" + task.id} tabIndex={-1} className="scroll-mt-20 focus:outline-signal">
                <div className="flex items-center gap-2 px-3 py-4 sm:px-5 hover:bg-surface/50">
                  <button className="flex flex-1 min-w-0 flex-wrap gap-2 items-center cursor-pointer text-left" aria-expanded={opened === task.id}
                    onClick={() => setOpened(opened === task.id ? "" : task.id)}>
                    <span className="font-mono text-ink-faint text-xs">{String(task.position).padStart(2, "0")}</span>
                    <span className="flex-1 break-words min-w-20">{task.domain || "Awaiting match"}
                      {edit && task.events.length > 0 && <span className="block mt-1 text-xs text-ink-dim">{when(task.events[0].createdAt)}{task.stage === "BLOCKED" && task.events[0].note && <span className="block line-clamp-2 text-ink">{task.events[0].note}</span>}</span>}
                    </span>
                    <span className={pill(task.stage === "DECLINED" || task.stage === "BLOCKED" ? "warn" : task.stage === "WORKING" ? "signal" : submitted(task.stage) ? "good" : "neutral")}>{stages[task.stage]}</span>
                    <span className="text-signal">{edit ? "Update" : "Details"} {opened === task.id ? "−" : "+"}</span>
                  </button>
                  {proof && <Proof id={proof.id} />}
                </div>
                {opened === task.id && <div className="p-4 pt-1 space-y-3">
                  {edit && <UpdateTask options={options} key={task.version} task={task} order={order} hasNext={!!next && !submitted(task.stage)} onSaved={advance => {
                    setOpened("");
                    if (advance && next) {
                      setQuery("");
                      setStage("");
                      jump(next.id, order.tasks);
                    }
                    refresh();
                  }} />}
                  {!edit && !task.events.length && <p className="text-ink-dim">We’re matching this slot to a relevant directory.</p>}
                  {task.events.map(event => <Activity event={event} key={event.id} />)}
                </div>}
              </div>;
            })}
          </div>
        </>}
      </>}
    </div>
  );
}

function Proof({ id }: { id: string }) {
  return <a className="text-signal text-xs font-semibold underline" target="_blank" rel="noreferrer" href={api + "/proof/" + id}>Proof ↗</a>;
}

function Activity({ event }: { event: Task["events"][number] }) {
  return <div className="border-l-2 border-signal pl-4 space-y-1 break-words">
    <p><strong>{event.domain}</strong> · {stages[event.stage]} · <time className="text-xs text-ink-dim">{when(event.createdAt)}</time></p>
    {event.note && <p>{event.note}</p>}
    {event.hasProof && <Proof id={event.id} />}
    {event.listingUrl && <a className="ml-2 text-signal text-xs underline" href={event.listingUrl} target="_blank" rel="noreferrer">View listing ↗</a>}
  </div>;
}
