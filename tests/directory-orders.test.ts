// node --env-file=.env.local --import tsx --test tests/directory-orders.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { POST as webhook } from "../app/api/webhooks/dodo/route";
import { prisma } from "../lib/db";
import { brand, reconcileOrder, directoryCheckout, testProducts } from "../lib/directory-orders/payment";
import { submissionDue, submitted, packages } from "../lib/directory-orders/shared";
import { orderInput } from "../lib/directory-orders/validation";
import catalog from "../lib/directory-orders/catalog.json";

test("service terms and directory inventory", () => {
  assert.ok(catalog.length >= 120);
  assert.equal(new Set(catalog.map(row => row.domain)).size, catalog.length);
  for (const site of catalog) {
    assert.equal(new URL(site.url).protocol, "https:");
    assert.doesNotMatch(site.domain, /producthunt/i);
  }
  assert.equal(submissionDue("2026-12-18T12:00:00Z", 50), "Dec 25, 2026");
  assert.equal(submissionDue("2026-12-19T12:00:00Z", 110), "Jan 1, 2027");
  assert.equal(submitted("BLOCKED"), false);
  assert.equal(submitted("SUBMITTED"), true);
  assert.equal(submitted("DECLINED"), true);
  const input = { quantity: 50, name: "Demo", websiteUrl: "https://example.org", brief: "My test product", authorized: true };
  assert.deepEqual(orderInput.parse({ ...input, amountCents: 0, admin: true }), input);
  assert.equal(orderInput.safeParse({ ...input, quantity: 51 }).success, false);
  assert.equal(orderInput.safeParse({ ...input, assetUrl: "javascript:alert(1)" }).success, false);
});

const local = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname === "localhost";
test("signed webhooks, concurrent payment returns and full refunds", { skip: !local }, async t => {
  const id = randomUUID();
  const key = randomUUID();
  process.env.DODO_PAYMENTS_API_KEY = "local-test-fixture";
  process.env.DODO_PAYMENTS_WEBHOOK_SECRET = key;
  process.env.DODO_PAYMENTS_ENV = "live_mode";
  delete process.env.DODO_DIRECTORY_API_KEY;
  process.env.DODO_DIRECTORY_ENV = "test_mode";
  assert.equal(directoryCheckout(50), null);
  process.env.DODO_PAYMENTS_ENV = "test_mode";
  const owner = await prisma.user.create({ data: { username: id, email: id + "@example.invalid" } });
  t.after(async () => {
    await prisma.user.delete({ where: { id: owner.id } });
    await prisma.$disconnect();
  });
  let payment: Record<string, unknown> = {};
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    assert.equal(url.origin, "https://test.dodopayments.com");
    if (url.pathname.startsWith("/checkouts/")) return Response.json({ id: payment.checkout_session_id, payment_id: payment.payment_id });
    assert.equal(url.pathname, "/payments/" + payment.payment_id);
    return Response.json(payment);
  });
  function send(type: string, valid = true) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ type, data: payment });
    const signature = createHmac("sha256", key).update(id + "." + timestamp + "." + body).digest("base64");
    return webhook(new Request("http://localhost/api/webhooks/dodo", {
      method: "POST", body, headers: {
        "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": valid ? "v1," + signature : "v1,bad",
      },
    }));
  }
  for (const { quantity, price } of packages) {
    const order = await prisma.directoryOrder.create({
      data: {
        ownerId: owner.id, name: "Demo", websiteUrl: "https://example.org", brief: "Test order",
        quantity, amountCents: price * 100, productId: testProducts[quantity], sessionId: randomUUID(),
      },
    });
    payment = {
      payment_id: randomUUID(), status: "succeeded", checkout_session_id: order.sessionId,
      brand_id: brand, metadata: { directoryOrderId: order.id }, total_amount: 1, currency: "USD",
      product_cart: [{ product_id: order.productId, quantity: 1 }],
    };
    assert.equal((await send("payment.succeeded", false)).status, 401);
    assert.equal(await reconcileOrder(order), false);
    payment.total_amount = order.amountCents;
    payment.metadata = { directoryOrderId: "wrong" };
    assert.equal(await reconcileOrder(order), false);
    payment.metadata = { directoryOrderId: order.id };
    const tasks = () => prisma.directoryTask.count({ where: { orderId: order.id } });
    assert.equal(await tasks(), 0);
    const [callback, verified] = await Promise.all([send("payment.succeeded"), reconcileOrder(order)]);
    assert.equal(callback.status, 200);
    assert.equal(verified, true);
    assert.equal((await send("payment.succeeded")).status, 200);
    assert.equal(await tasks(), quantity);
    payment.refund_status = "full";
    assert.equal((await send("refund.succeeded")).status, 200);
    await send("payment.succeeded");
    assert.equal((await prisma.directoryOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "REFUNDED");
  }
});
