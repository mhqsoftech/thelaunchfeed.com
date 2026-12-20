"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { packages, orderFormPath, stages, submitted, submissionDue } from "@/lib/directory-orders/shared";
import type { Order, Task } from "@/lib/directory-orders/queries";
import { btn, primary, secondary, cardPad, pill, input, notice } from "@/app/admin/ui";
import { Catalog, UpdateTask } from "./OrderTools";

type Summary = Pick<Order, "id" | "name" | "amountCents" | "createdAt" | "quantity" | "status"> & { _count: { tasks: number } };
const api = "/api/directory-orders";
const when = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function progress(order: Summary) {
  if (order.status !== "PAID") return order.status === "PENDING" ? "Awaiting payment" : order.status;
  return order._count.tasks + " / " + order.quantity + " submitted";
}

export type DirectoryCatalog = typeof import("@/lib/directory-orders/catalog.json");
type Props = { catalog: DirectoryCatalog; admin?: boolean; orderId?: string; cancelled?: boolean; canEdit?: boolean };

export default function OrderDashboard({ catalog: sites, admin = false, orderId, cancelled, canEdit }: Props) {
  const options = useMemo(() => [...sites].sort((a, b) => a.name.localeCompare(b.name)), [sites]);
  const [adminSelection, setSelected] = useState<string>();
  const selected = admin ? adminSelection : orderId;
  const [orders, setOrders] = useState<Summary[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [catalog, showCatalog] = useState(false);
  useEffect(() => {
    if (selected || catalog) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const res = await fetch(api + (admin ? "?admin=1" : ""), { signal: controller.signal });
        if (!res.ok) throw new Error();
        setOrders(await res.json());
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("Unable to refresh orders. Check your sign-in.");
      }
    }
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 10000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [selected, admin, catalog]);

  if (selected) return (
    <div className="space-y-4">
      {admin
        ? <button className={btn + " " + secondary} onClick={() => setSelected(undefined)}>← All orders</button>
        : <Link className="text-sm text-signal font-semibold" href="/directory-orders">← My orders</Link>}
      <OrderView options={options} key={selected} id={selected} edit={!!(admin || canEdit)} cancelled={cancelled} />
    </div>
  );
  const visible = orders?.filter(o => (o.name + " " + o.id).toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-4 text-sm text-ink">
      <div className="flex gap-2 items-center flex-wrap">
        {admin && <button className={btn + " " + secondary} onClick={() => showCatalog(!catalog)}>
          {catalog ? "← Order queue" : "Browse directories"}
        </button>}
        {admin ? packages.map(plan => (
          <Link key={plan.quantity} href={orderFormPath(plan.quantity)} className={btn + " " + primary}>
            + {plan.quantity} submissions · $0
          </Link>
        )) : <Link className={btn + " " + primary} href="/pricing#directories">Order submissions</Link>}
      </div>
      {catalog ? <Catalog options={options} /> : <>
        <input aria-label="Find order" className={input + " w-full"} placeholder="Search by product or order ID" value={query} onChange={e => setQuery(e.target.value)} />
        {error && <p role="alert">{error}</p>}
        {!orders && !error && <p>Loading orders…</p>}
        {visible?.length === 0 && <p className={cardPad}>{query ? "No matching orders." : "No directory orders yet."}</p>}
        {visible?.map(o => {
          const body = <>
            <div className="min-w-0 break-words">
              <strong className="text-base">{o.name}</strong>
              <p className="mt-1 text-xs text-ink-dim">{when(o.createdAt)} · {o.amountCents ? "$" + o.amountCents / 100 + " test" : "Complimentary · $0"} · {o.id}</p>
            </div>
            <span className={pill(o._count.tasks === o.quantity ? "good" : "signal")}>{progress(o)} →</span>
          </>;
          const style = cardPad + " w-full flex flex-wrap justify-between gap-3 items-center text-left hover:border-signal cursor-pointer";
          return admin ? <button key={o.id} onClick={() => setSelected(o.id)} className={style}>{body}</button>
            : <Link key={o.id} href={"/directory-orders?order=" + o.id} className={style}>{body}</Link>;
        })}
      </>}
    </div>
  );
}

function OrderView({ options, id, edit, cancelled }: { options: DirectoryCatalog; id: string; edit: boolean; cancelled?: boolean }) {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [opened, setOpened] = useState("");
  const [timeline, showTimeline] = useState(false);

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
  const filtered = order.tasks.filter(t => (!stage || stage === t.stage) && (t.domain || "Awaiting match").toLowerCase().includes(query.toLowerCase()));
  const events = order.tasks.flatMap(t => t.events).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="space-y-4 text-sm">
      {error && <p role="alert" className={notice("bad")}>{error}</p>}
      <section className={cardPad + " space-y-3"}>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <h2 className="text-xl font-bold break-all">{order.name}</h2>
          <span className={pill("signal")}>{order.amountCents ? "$" + order.amountCents / 100 + " · Dodo test" : "Admin · Complimentary $0"}</span>
        </div>
        <a className="text-signal break-all" href={order.websiteUrl} target="_blank" rel="noreferrer">{order.websiteUrl} ↗</a>
        <details open={edit}>
          <summary className="cursor-pointer font-semibold">Product brief</summary>
          <p className="whitespace-pre-wrap break-words my-2">{order.brief}</p>
          {order.assetUrl && <a className="text-signal" target="_blank" rel="noreferrer" href={order.assetUrl}>Logo or media kit ↗</a>}
          {edit && <p className="text-ink-dim break-all mt-2">{order.owner.name} · {order.owner.email}</p>}
        </details>
        {order.status === "PAID" && order.paidAt && <>
          <div className="flex justify-between flex-wrap gap-2 border-t border-hairline pt-4">
            <strong aria-live="polite">{done} of {order.quantity} submitted</strong>
            <span>{remaining ? "Submit by " + submissionDue(order.paidAt, order.quantity) : "Submissions complete"}</span>
          </div>
          <progress aria-label="Submission progress" value={done} max={order.quantity} className="w-full h-2 accent-[var(--color-signal)]" />
          <p className="text-xs text-ink-dim">Submission progress refreshes every 5 seconds. Open a directory to view its updates and screenshot proof.</p>
        </>}
      </section>
      {order.status !== "PAID" ? <div className={cardPad + " space-y-3"}>
        {order.status === "PENDING" ? <>
          <p>{cancelled ? "Checkout cancelled. No submissions have started." : "Awaiting payment confirmation. Work starts after payment clears."}</p>
          <button className={btn + " " + secondary} onClick={refresh}>Refresh payment</button>
          <Link href={orderFormPath(order.quantity)} className="ml-3 text-signal">New checkout</Link>
        </> : <p>Payment status · {order.status}</p>}
      </div> : <>
        <div className="flex gap-2">
          <button className={btn + " " + (timeline ? secondary : primary)} onClick={() => showTimeline(false)}>Directories ({order.quantity})</button>
          <button className={btn + " " + (timeline ? primary : secondary)} onClick={() => showTimeline(true)}>Timeline ({events.length + 1})</button>
        </div>
        {timeline ? <ol className={cardPad + " space-y-4"}>
          {events.map(event => <li key={event.id}><Activity event={event} /></li>)}
          <li className="border-l-2 border-signal pl-4"><strong>{order.amountCents ? "Payment confirmed" : "Complimentary order started"}</strong> · {when(order.paidAt!)}
            <p>{order.quantity} submissions queued for directory matching.</p>
          </li>
        </ol> : <>
          <div className="flex gap-2 flex-wrap">
            <input className={input + " flex-1 min-w-32"} aria-label="Search directories" placeholder="Search domains" value={query} onChange={e => setQuery(e.target.value)} />
            <select className={input} aria-label="Filter status" value={stage} onChange={e => setStage(e.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label} ({order.tasks.filter(t => t.stage === key).length})</option>)}
            </select>
          </div>
          <div className="divide-y divide-hairline border border-hairline rounded-xl bg-card">
            {filtered.length === 0 && <p className="p-4">No matching directories.</p>}
            {filtered.map(task => {
              const proof = task.events.find(e => e.hasProof);
              return <div key={task.id}>
                <div className="flex items-center gap-2 p-3">
                  <button className="flex flex-1 min-w-0 flex-wrap gap-2 items-center cursor-pointer text-left" aria-expanded={opened === task.id}
                    onClick={() => setOpened(opened === task.id ? "" : task.id)}>
                    <span className="font-mono text-ink-faint text-xs">{String(task.position).padStart(2, "0")}</span>
                    <span className="flex-1 break-all">{task.domain || "Awaiting match"}</span>
                    <span className={pill(task.stage === "DECLINED" || task.stage === "BLOCKED" ? "warn" : submitted(task.stage) ? "good" : "neutral")}>{stages[task.stage]}</span>
                    <span className="text-signal">{edit ? "Update" : "Details"} {opened === task.id ? "−" : "+"}</span>
                  </button>
                  {proof && <Proof id={proof.id} />}
                </div>
                {opened === task.id && <div className="p-4 pt-1 space-y-3">
                  {edit && <UpdateTask options={options} key={task.version} task={task} tasks={order.tasks} onSaved={() => { setOpened(""); refresh(); }} />}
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
