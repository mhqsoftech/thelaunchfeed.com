import type { Order } from "@/lib/directory-orders/queries";
import { stageTotals, workload } from "@/lib/directory-orders/progress";
import { stages, submitted, submissionDue } from "@/lib/directory-orders/shared";
import { pill } from "@/app/admin/ui";

export function WorkProgress({ order, now, available, filter, select }: {
  order: Order; now: Date; available: number; filter: string; select: (stage: string) => void;
}) {
  if (!order.paidAt) return null;
  const totals = stageTotals(order.tasks);
  const plan = workload(order.paidAt, order.quantity, totals.done, now);
  const proofs = order.tasks.filter(t => submitted(t.stage) && t.events.some(e => e.hasProof && submitted(e.stage) && e.domain === t.domain)).length;
  const percent = Math.floor(100 * totals.done / order.quantity);
  const due = submissionDue(order.paidAt, order.quantity);
  const unmatched = order.tasks.filter(t => !t.domain).length;
  return <div className="mt-6 space-y-5">
    <div className="grid gap-4 md:grid-cols-[1fr_auto] items-end">
      <div>
        <div className="flex gap-2 items-baseline justify-between flex-wrap">
          <h3 className="text-sm font-medium" aria-live="polite"><strong className="text-3xl font-semibold tabular-nums tracking-tight">{totals.done}</strong> of {order.quantity} submitted</h3>
          <span className="text-base font-mono tabular-nums">{percent}%</span>
        </div>
        <div role="progressbar" aria-label="Submissions completed" aria-valuenow={totals.done} aria-valuemax={order.quantity}
          className="mt-3 h-2.5 rounded-full bg-raised overflow-hidden">
          <div className="h-full rounded-full bg-verified transition-[width]" style={{width: totals.done / order.quantity * 100 + "%"}} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-ink-dim">
          <span>{plan.remaining} remaining</span>
          <span className={proofs < totals.done ? "text-signal" : ""}>{proofs} of {totals.done} with proof</span>
          <span>{totals.LIVE} published</span>
          {!!totals.DECLINED && <span>{totals.DECLINED} declined</span>}
        </div>
      </div>
      <div className="rounded-xl bg-surface px-4 py-3 md:min-w-56">
        <span className={pill(!plan.remaining ? "good" : plan.overdue ? "bad" : plan.dueToday ? "warn" : "neutral")}>
          {!plan.remaining ? "Submissions complete" : (plan.overdue ? "Overdue" : plan.dueToday ? "Due today" : "Due") + " · " + due}
        </span>
        <p className="mt-2 text-xs font-medium">{!plan.remaining ? "All submission slots filled" : plan.overdue ? plan.remaining + " still to submit"
          : plan.daily + " per business day · " + plan.days + (plan.days === 1 ? " day left" : " days left")}</p>
      </div>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2" role="group" aria-label="Filter submission progress">
      {([["QUEUED","bg-ink-faint"],["WORKING","bg-signal"],["BLOCKED","bg-amber-500"],["done","bg-verified"]] as const).map(([key,color]) =>
        <button key={key} aria-pressed={filter === key} onClick={() => select(filter === key ? "" : key)}
          className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-surface hover:bg-raised aria-pressed:ring-2 aria-pressed:ring-signal text-xs text-left">
          <span className={"size-2 rounded-full " + color} />{key === "done" ? "All submitted" : stages[key]}
          <strong className="ml-auto tabular-nums text-lg">{totals[key]}</strong>
        </button>)}
    </div>
    {unmatched > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-dim">
      <span>{unmatched} awaiting a match · {available} unused directories after exclusions</span>
      {available < unmatched && <span className="font-medium text-signal">Review at least {unmatched - available} more {unmatched - available === 1 ? "directory" : "directories"}</span>}
    </div>}
  </div>;
}
