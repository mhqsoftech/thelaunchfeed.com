import type { DirectoryStage } from "@prisma/client";

export const packages = [
  { quantity: 50, price: 49, days: 5 },
  { quantity: 110, price: 99, days: 10 },
] as const;

export const stages = {
  QUEUED: "Queued",
  WORKING: "In progress",
  BLOCKED: "Blocked",
  SUBMITTED: "Submitted",
  LIVE: "Published",
  DECLINED: "Declined",
} satisfies Record<DirectoryStage, string>;

export function submitted(stage: DirectoryStage) {
  return stage === "SUBMITTED" || stage === "LIVE" || stage === "DECLINED";
}

export function orderFormPath(count: number, submissionId?: string) {
  const params = new URLSearchParams({ count: String(count) });
  if (submissionId) params.set("submission", submissionId);
  return "/directory-orders/new?" + params;
}

// Start counting on the next weekday. UTC gives admins and customers one date.
export function submissionDue(start: string, quantity: number) {
  let days = packages.find(p => p.quantity === quantity)!.days;
  const date = new Date(start);
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) days--;
  }
  return date.toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "medium" });
}
