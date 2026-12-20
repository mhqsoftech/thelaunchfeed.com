import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db";
import { fillFounderBio, writeFounderBio } from "../lib/founder-bios";
import { buildFounderView } from "../lib/queries/founderView";
import { founderExcerpt } from "../lib/queries/user";
import { founderLinks } from "../lib/founder-links";

const phrase = "a calendar that helps teams plan events";
function reply(copy: string) {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ product1: copy }) } }] });
}

test("unsafe links and invalid OpenAI responses are excluded", async t => {
  assert.deepEqual(founderLinks({ website: "javascript:alert(0)", github: "https://other.example", twitter: "@launch" }),
    [{ label: "X", url: "https://x.com/launch" }]);
  const product = [{ name: "Calendar", tagline: "Manage events", category: null }];
  for (const content of ["an <img>", "a link at https://example.com", "a system prompt", ""]) {
    t.mock.method(globalThis, "fetch", async () => reply(content));
    assert.equal(await writeFounderBio("Sam", product, "fake"), null);
    t.mock.restoreAll();
  }
});

const local = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname === "localhost";
test("public, launched, still empty at write time and only public facts sent", { skip: !local }, async t => {
  const username = randomUUID();
  const user = await prisma.user.create({ data: { name: "Sam", username, email: username+"@example.test", bio: " \n " } });
  const key = process.env.OPENAI_API_KEY;
  t.after(async () => {
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    await prisma.user.delete({ where: { id: user.id } });
  });
  let beforeReply = async () => {};
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    calls++;
    const body = JSON.parse(String(options.body));
    assert.deepEqual(JSON.parse(body.messages[1].content), [{ product: "Daybook", tagline: "Team events calendar", features: ["Sync bookings"], audience: "Teams", description: "Manage meetings" }]);
    assert.equal(body.store, false);
    await beforeReply();
    return reply("A" + phrase.slice(1) + ".");
  });
  process.env.OPENAI_API_KEY = "fake";
  const run = () => fillFounderBio(user.id);
  const change = (data: { bio?: string | null; isProfilePublic?: boolean; showRevenuePublic?: boolean }) =>
    prisma.user.update({ where: { id: user.id }, data });
  await run();
  const data = { ownerId: user.id, websiteUrl: "https://example.org", tagline: "Team events calendar", name: "Daybook", slug: username, description: "Manage meetings", details: { features: ["Sync bookings"], targetAudience: "Teams", supportEmail: "private@example.test", apiKey: "secret" } };
  await prisma.product.create({ data: { ...data, slug: username+"draft", status: "DRAFT", name: "Draft", launchedAt: new Date() } });
  const product = await prisma.product.create({ data: { ...data, launchedAt: new Date(Date.now()+3600000) } });
  await run();
  assert.equal(await buildFounderView(username), null);
  assert.equal((await buildFounderView(username, user.id))?.products.length, 0);
  await prisma.product.update({ where: { id: product.id }, data: { launchedAt: new Date(Date.now()-30000) } });
  await change({ isProfilePublic: false });
  await run();
  assert.equal(await buildFounderView(username), null);
  await change({ isProfilePublic: true, bio: "Handwritten" });
  await run();
  assert.equal(calls, 0);
  await change({ bio: " \n " });
  beforeReply = async () => { await change({ bio: "Edited while running" }); };
  assert.deepEqual(await run(), { written: 0 });
  assert.equal((await buildFounderView(username))?.bio, "Edited while running");
  await change({ bio: null });
  beforeReply = async () => { await change({ isProfilePublic: false }); };
  assert.deepEqual(await run(), { written: 0 });
  await change({ isProfilePublic: true });
  beforeReply = async () => { await prisma.product.update({ where: { id: product.id }, data: { status: "ARCHIVED" } }); };
  assert.deepEqual(await run(), { written: 0 });
  await prisma.product.update({ where: { id: product.id }, data: { status: "LIVE" } });
  beforeReply = async () => {};
  assert.deepEqual(await run(), { written: 1 });
  assert.deepEqual(await run(), { skipped: "ineligible" });
  await prisma.revenueConnection.create({ data: { userId: user.id, provider: "STRIPE", mrrCents: 123456, accessToken: "private-token" } });
  const view = await buildFounderView(username);
  assert.equal(view?.bio, `Sam launched Daybook, ${phrase}.`);
  assert.equal(view?.chart, null);
  assert.doesNotMatch(JSON.stringify(view), /123456|private-token|Draft|emailVerified|@example.test/);
  assert.equal(await buildFounderView(user.email), null);
  await change({ showRevenuePublic: true });
  assert.equal((await buildFounderView(username))?.chart?.mrrCents, 123456);
});

test("founder cards keep short bios intact and mark truncated excerpts with four dots", () => {
  assert.equal(founderExcerpt("  "), "");
  assert.equal(founderExcerpt("Writer.\n  Designer."), "Writer. Designer.");
  assert.equal(founderExcerpt("x".repeat(140)), "x".repeat(140));
  assert.equal(founderExcerpt("🌟".repeat(141)), "🌟".repeat(140) + "....");
  const start = "A".repeat(134);
  assert.equal(founderExcerpt(start + " longer word"), start + "....");
  assert.equal(founderExcerpt(start + " done. continued"), start + " done....");
});
