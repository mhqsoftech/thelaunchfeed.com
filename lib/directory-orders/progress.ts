import type { DirectoryStage } from "@prisma/client";
import { dueDate } from "./shared";

export function stageTotals(rows: {stage: DirectoryStage; count?: number}[]) {
  const counts = { QUEUED: 0, WORKING: 0, BLOCKED: 0, SUBMITTED: 0, LIVE: 0, DECLINED: 0 };
  for (const row of rows) counts[row.stage] += row.count ?? 1;
  return { ...counts, done: counts.SUBMITTED + counts.LIVE + counts.DECLINED };
}

// Deadlines are inclusive UTC dates. The payment day does not consume a business day.
export function workload(paid: string, quantity: number, done: number, now: Date) {
  const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const today = day(now);
  const due = day(dueDate(paid, quantity));
  const remaining = Math.max(0, quantity - done);
  let days = 0;
  for (let t = Math.max(today, day(new Date(paid)) + 86400000); t <= due; t += 86400000) {
    const weekday = new Date(t).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days++;
  }
  return {
    overdue: remaining > 0 && due < today,
    dueToday: remaining > 0 && due === today,
    days, remaining, daily: days ? Math.ceil(remaining / days) : null,
  };
}
