import assert from "node:assert/strict";
import test from "node:test";
import { clientIp, CLIENT_IP_HEADER, withClientIp } from "../lib/client-ip";
import { commentBlockReason, commentEditBlockReason } from "../lib/comment-limits";
import { isDisposableEmail } from "../lib/disposable-email";

const NOW = new Date("2026-12-25T12:00:00Z");
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000);
const SPAM = "FREE GPU GIVEAWAY only at example dot test, can my PC run it?";

type Row = { body: string; createdAt: Date; productId: string; userId: string };

function check(rows: Partial<Row>[], input: Partial<{ body: string; isFounder: boolean; joined: Date }> = {}) {
  const all = rows.map((r) => ({ body: "x", createdAt: ago(3600), productId: "p", userId: "u", ...r }))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  let call = 0;
  const tx = {
    $queryRaw: async () => [],
    comment: { findMany: async () => (call++ === 0 ? all.filter((r) => r.userId === "u" && r.createdAt >= ago(86400)) : all) },
  };
  return commentBlockReason(
    tx as never,
    { id: "u", createdAt: input.joined ?? ago(30 * 86400) },
    { body: input.body ?? "A new thought", productId: "p", isFounder: input.isFounder ?? false },
    NOW,
  );
}
const times = (n: number, start: number, step: number) =>
  Array.from({ length: n }, (_, i) => ({ body: `c${i}`, createdAt: ago(start + i * step) }));

test("normal comments pass; rapid, burst and daily floods are blocked", async () => {
  assert.equal(await check([]), null);
  assert.equal(await check(times(4, 20, 60)), null);
  assert.match((await check(times(1, 3, 1)))!, /too fast/);
  assert.match((await check(times(5, 20, 60)))!, /in a row/);
  assert.match((await check(times(20, 700, 700)))!, /today's comment limit/);
});

test("new accounts get a lower daily limit and founders a higher one", async () => {
  const five = times(5, 700, 700);
  assert.equal(await check(five), null);
  assert.match((await check(five, { joined: ago(7200) }))!, /today's comment limit/);
  assert.equal(await check(times(10, 20, 30), { isFounder: true, joined: ago(7200) }), null);
});

test("repeated text is blocked across accounts, but short thanks are allowed", async () => {
  assert.match((await check([{ body: SPAM }], { body: `  ${SPAM.toLowerCase()}!!! 🎁` }))!, /already been posted/);
  assert.match((await check([{ body: SPAM, userId: "someone-else" }], { body: SPAM }))!, /already been posted/);
  assert.equal(await check([{ body: "Thank you!" }], { body: "Thank you!" }), null);
});

test("edits can't be rapid or turn a comment into repeated text", async () => {
  let justEdited = 0;
  let where: { id?: { not: string } } = {};
  const tx = {
    $queryRaw: async () => [],
    comment: {
      count: async () => justEdited,
      findMany: async (query: { where: typeof where }) => { where = query.where; return [{ body: SPAM }]; },
    },
  };
  const edit = (body: string) => commentEditBlockReason(tx as never, "u", { commentId: "mine", body, productId: "p" }, NOW);
  assert.equal(await edit("A clearer version of the question I asked about this product"), null);
  assert.deepEqual(where.id, { not: "mine" });
  assert.match((await edit(SPAM))!, /already been posted/);
  justEdited = 1;
  assert.match((await edit("Fixed a typo"))!, /too fast/);
});

const h = (values: Record<string, string>) => new Headers(values);

test("visitor IP is read from Cloudflare only when Cloudflare made the connection", () => {
  assert.equal(clientIp(h({ "x-real-ip": "172.68.1.1", "cf-connecting-ip": "203.0.113.9" })), "203.0.113.9");
  assert.equal(clientIp(h({ "x-real-ip": "2606:4700::1", "cf-connecting-ip": "2001:db8::5" })), "2001:db8::5");
  assert.equal(clientIp(h({ "x-real-ip": "198.51.100.7", "cf-connecting-ip": "203.0.113.9" })), "198.51.100.7");
  assert.equal(clientIp(h({ "x-real-ip": "172.68.1.1", "cf-connecting-ip": "nonsense" })), "172.68.1.1");
  assert.equal(clientIp(h({})), null);
});

test("a forged internal IP header is replaced and the request body survives", async () => {
  const req = await withClientIp(new Request("https://example.test/api/auth/sign-in/email", {
    method: "POST", body: "{\"a\":1}",
    headers: { [CLIENT_IP_HEADER]: "9.9.9.9", "x-real-ip": "198.51.100.7", cookie: "k=v" },
  }));
  assert.equal(req.headers.get(CLIENT_IP_HEADER), "198.51.100.7");
  assert.equal(req.headers.get("cookie"), "k=v");
  assert.equal(req.method, "POST");
  assert.deepEqual(await req.json(), { a: 1 });
  const none = await withClientIp(new Request("https://example.test/", { headers: { [CLIENT_IP_HEADER]: "9.9.9.9" } }));
  assert.equal(none.headers.get(CLIENT_IP_HEADER), null);
});

test("the request Next.js wraps in a Proxy is never passed to the Request constructor", async () => {
  // Node 22 accepts a proxied Request and Node 24 throws. A plain object fails on both.
  const wrapped = {
    url: "https://example.test/api/auth/ok", method: "POST", headers: new Headers({ "x-real-ip": "198.51.100.7" }),
    arrayBuffer: async () => new TextEncoder().encode("{}").buffer,
  } as unknown as Request;
  const req = await withClientIp(wrapped);
  assert.equal(req.headers.get(CLIENT_IP_HEADER), "198.51.100.7");
  assert.equal(await req.text(), "{}");
});

test("throwaway inboxes are caught by domain or mail server, and DNS errors fail open", async () => {
  const dns = (ip: string) => ({
    resolveMx: async () => [{ exchange: "mail.example.test", priority: 10 }],
    resolve4: async () => [ip],
  }) as never;
  const broken = { resolveMx: async () => { throw new Error("ETIMEOUT"); } } as never;
  assert.equal(await isDisposableEmail("a@Mailinator.com", broken), true);
  assert.equal(await isDisposableEmail("a@x.mailinator.com", broken), true);
  assert.equal(await isDisposableEmail("a@fresh-domain.test", dns("138.197.231.202")), true);
  assert.equal(await isDisposableEmail("a@company.test", dns("192.0.2.10")), false);
  assert.equal(await isDisposableEmail("a@company.test", broken), false);
});
