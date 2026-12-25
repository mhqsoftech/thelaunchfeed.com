import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { stageTotals, workload } from "../lib/directory-orders/progress";
import OrderDashboard from "../app/directory-orders/OrderDashboard";
import { WorkProgress } from "../app/directory-orders/WorkProgress";
import type { Order } from "../lib/directory-orders/queries";

const paid = "2026-12-18T23:55:00Z"; // Friday
test("business-day pace excludes payment day and weekends and includes the full UTC deadline", () => {
  assert.deepEqual(workload(paid, 50, 0, new Date(paid)), {
    days: 5, daily: 10, remaining: 50, overdue: false, dueToday: false,
  });
  assert.equal(workload(paid, 110, 0, new Date("2026-12-20")).daily, 11);
  assert.equal(workload(paid, 50, 17, new Date("2026-12-22")).daily, 9);
  assert.deepEqual(workload(paid, 50, 46, new Date("2026-12-25T23:59:59Z")), {
    days: 1, daily: 4, remaining: 4, overdue: false, dueToday: true,
  });
  assert.equal(workload(paid, 50, 46, new Date("2026-12-26")).overdue, true);
  assert.equal(workload(paid, 50, 50, new Date("2026-12-26")).overdue, false);
});

test("progress counts submitted slots only once, separates outcomes and counts proof by slot", () => {
  const order = { paidAt: paid, quantity: 50, tasks: ["QUEUED","WORKING","BLOCKED","SUBMITTED","LIVE","DECLINED"]
    .map((stage, i) => ({ stage, domain: i ? "example.com" : null, events: i > 3 ? [{hasProof:true,stage,domain:"example.com"}, {hasProof:true,stage,domain:"example.com"}] : [] })) } as Order;
  assert.equal(stageTotals(order.tasks).done, 3);
  const html = renderToStaticMarkup(createElement(WorkProgress, { order, available: 0, now: new Date(paid), filter:"BLOCKED", select(){} }));
  assert.match(html, /aria-valuenow="3"/);
  assert.match(html, /2 of 3 with proof/);
  assert.match(html, /1 published/);
  assert.match(html, /1 declined/);
  assert.match(html, /47 remaining/);
  assert.match(html, /Review at least 1 more/);
});

test("extension setup and download appear in the empty admin queue only", () => {
  const render = (admin: boolean) => renderToStaticMarkup(createElement(OrderDashboard, {admin, catalog: []}));
  assert.match(render(true), /Download extension/);
  assert.match(render(true), /\/api\/directory-orders\/extension/);
  assert.doesNotMatch(render(false), /Directory Assistant|Download extension|Extension setup/);
});
