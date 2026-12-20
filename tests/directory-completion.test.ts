// Run against local Postgres. Roll back all writes, including the outbox.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db";
import { queueCompletion } from "../lib/directory-orders/completion";
import { taskSlots } from "../lib/directory-orders/payment";
import { mailId, lockIntake, pauseKey } from "../lib/directory-orders/settings";
import { defaultMail, fillTemplate } from "../lib/directory-orders/shared";
import { mailInput, listingInput } from "../lib/directory-orders/validation";

test("listing media and mail templates accept only expected formats", () => {
  assert.equal(listingInput.safeParse({ demoUrl: "javascript:bad" }).success, false);
  assert.equal(listingInput.safeParse({ screenshots: Array(6).fill("https://example.org/a") }).success, false);
  assert.equal(mailInput.safeParse({ ...defaultMail, subject: "{{unknown}}" }).success, false);
  assert.equal(mailInput.safeParse({ ...defaultMail, subject: "Subject\nNew header" }).success, false);
  const result = fillTemplate(defaultMail, { name: "Demo", quantity: 110, product: "Sample\nApp" });
  assert.match(result.subject, /Sample App · 110/);
});

const local = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname === "localhost";
for (const quantity of [50, 110]) {
  test(`${quantity} submissions require proof and queue exactly one completion`, { skip: !local }, async () => {
    const rollback = new Error("test completed");
    await assert.rejects(prisma.$transaction(async tx => {
      const username = randomUUID();
      const owner = await tx.user.create({ data: { username, email: username + "@example.invalid" } });
      await tx.appSetting.upsert({ where: { key: pauseKey }, create: { key: pauseKey, value: true }, update: { value: true } });
      assert.equal(await lockIntake(tx), false);
      await tx.appSetting.update({ where: { key: pauseKey }, data: { value: false } });
      assert.equal(await lockIntake(tx), true);
      const enabled = quantity === 110;
      await tx.automationRule.upsert({
        where: { templateId: mailId }, create: { templateId: mailId, enabled, trigger: mailId }, update: { enabled },
      });
      const order = await tx.directoryOrder.create({ data: {
        ownerId: owner.id, status: "PAID", paidAt: new Date(), amountCents: 0, productId: "admin",
        websiteUrl: "https://example.org", name: "Demo", brief: "Private information", quantity,
        tasks: { createMany: { data: taskSlots(quantity).map(t => ({ ...t, domain: t.position + ".example.org", stage: "SUBMITTED" })) } },
      }, include: { tasks: true } });
      const events = order.tasks.map(t => ({
        taskId: t.id, actorId: owner.id, domain: t.domain!, stage: "SUBMITTED" as const, note: "", hasProof: true, proof: new Uint8Array([1]),
      }));
      await tx.directoryEvent.createMany({ data: events.slice(1) });
      assert.equal(await queueCompletion(tx, order.id, defaultMail), "incomplete");
      await tx.directoryEvent.create({ data: events[0] });
      assert.equal(await queueCompletion(tx, order.id), enabled ? "queued" : "paused");
      if (!enabled) assert.equal(await queueCompletion(tx, order.id, defaultMail), "queued");
      assert.equal(await queueCompletion(tx, order.id), "already_sent");
      assert.equal(await queueCompletion(tx, order.id, defaultMail), "already_sent");
      const logs = await tx.emailLog.findMany({ where: { toUserId: owner.id } });
      assert.equal(logs.length, 1);
      assert.equal(logs[0].triggerEvent, enabled ? mailId : "manual");
      assert.ok(logs[0].html?.includes(order.id));
      assert.ok(!logs[0].html?.includes(order.brief));
      assert.equal(await tx.jobQueue.count({ where: { dedupeKey: "completion:" + logs[0].id } }), 1);
      throw rollback;
    }, { timeout: 15000 }), e => e === rollback);
  });
}
