import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const local = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname === "localhost";

test("an unpaid directory package is brought up until it's paid for or declined", { skip: !local }, async (t) => {
  process.env.DODO_DIRECTORY_ENV = "test_mode";
  process.env.DODO_DIRECTORY_API_KEY = "test";
  const { prisma } = await import("@/lib/db");
  const { directoryReminders, rememberDirectories, wantedDirectories } = await import("@/lib/directory-orders/reminder");
  const id = `dr${randomUUID().slice(0, 8)}`;
  const [owner, other] = await Promise.all(["a", "b"].map((n) =>
    prisma.user.create({ data: { username: id + n, name: "Test", email: `${id}${n}@example.test` } })));
  const launch = (name: string, status: "DRAFT" | "SCHEDULED" | "PUBLISHED") => prisma.submission.create({
    data: {
      ownerId: owner.id, name, tagline: "Test", websiteUrl: "https://example.test", makerName: "Test", makerHandle: "@test",
      makerEmail: owner.email, status, scheduledFor: new Date(),
    },
  });
  const [live, queued, draft] = await Promise.all([launch("live", "PUBLISHED"), launch("queued", "SCHEDULED"), launch("draft", "DRAFT")]);
  t.after(async () => {
    await prisma.appSetting.deleteMany({ where: { key: { in: [live, queued, draft].map((s) => `directory.wanted.${s.id}`) } } });
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, other.id] } } });
    await prisma.$disconnect();
  });
  const names = async () => (await directoryReminders(owner.id)).map((r) => `${r.name} ${r.quantity} $${r.price}`).sort();

  assert.deepEqual(await names(), []);
  assert.equal(await rememberDirectories(other.id, live.id, 50), false, "only the owner can save a choice");
  await rememberDirectories(owner.id, live.id, 50);
  await rememberDirectories(owner.id, queued.id, 110);
  await rememberDirectories(owner.id, draft.id, 50);

  // An unpaid launch comes first, but its choice is kept for when it's finished.
  assert.deepEqual(await names(), ["live 50 $49", "queued 110 $99"]);
  assert.equal(await wantedDirectories(draft.id), 50);
  assert.deepEqual(await directoryReminders(other.id), []);

  const order = await prisma.directoryOrder.create({
    data: { ownerId: owner.id, submissionId: live.id, name: "live", websiteUrl: "https://example.test", brief: "Test", quantity: 50, amountCents: 4900, productId: "test" },
  });
  assert.deepEqual(await names(), ["live 50 $49", "queued 110 $99"], "an abandoned checkout still counts as unpaid");
  await prisma.directoryOrder.update({ where: { id: order.id }, data: { status: "PAID" } });
  assert.deepEqual(await names(), ["queued 110 $99"]);

  assert.equal(await rememberDirectories(other.id, queued.id, 0), false, "nobody else can decline it");
  await rememberDirectories(owner.id, queued.id, 0);
  assert.deepEqual(await names(), []);
});
