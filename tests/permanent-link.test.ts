import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { hasPermanentLink, pickProtectedDetails, stripProtectedDetails } from "@/lib/free-launch";

test("a maker can't grant themselves a permanent link, and edits keep a bought one", () => {
  assert.deepEqual(stripProtectedDetails({ permanentLink: true, launchTier: 0 }), { launchTier: 0 });
  assert.deepEqual(pickProtectedDetails({ permanentLink: true }), { permanentLink: true });
  assert.equal(hasPermanentLink({ permanentLink: true }), true);
  assert.equal(hasPermanentLink({ isPaidPlacement: true }), true);
  assert.equal(hasPermanentLink({ freeLaunch: { qualified: true } }), false);
});

const local = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname === "localhost";

test("buying a $5 or $10 placement makes a live product's link permanent", { skip: !local }, async (t) => {
  const { prisma } = await import("@/lib/db");
  const { activatePlacementSlot } = await import("@/lib/dodopayments");
  const { registry } = await import("@/lib/jobs/handlers");
  const id = `pl${randomUUID().slice(0, 8)}`;
  const user = await prisma.user.create({ data: { username: id, name: "Test", email: `${id}@example.test` } });
  t.after(async () => {
    await prisma.featuredSlot.deleteMany({ where: { product: { ownerId: user.id } } });
    await prisma.featuredPurchase.deleteMany({ where: { userId: user.id } });
    await prisma.badgeVerification.deleteMany({ where: { domain: { startsWith: id } } });
    await prisma.product.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  });

  // Free launches whose badge can't be found (.invalid never resolves).
  const free = (name: string, backlinkRel: string) =>
    prisma.product.create({
      data: {
        ownerId: user.id, name, slug: `${id}-${name}`, tagline: "Test", description: "Test",
        websiteUrl: `https://${id}-${name}.invalid`, status: "LIVE", launchedAt: new Date(),
        details: { freeLaunch: { qualified: true }, backlinkRel, audience: "Teams" },
      },
    });
  const purchase = (name: string, amountCents: number, status: "PENDING" | "PAID" | "REFUNDED", position?: "RAIL") =>
    prisma.featuredPurchase.create({
      data: { id: `${id}-${name}`, userId: user.id, stripeSessionId: `${id}-${name}`, amountCents, status, position },
    });
  const details = async (productId: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).details as Record<string, unknown>;

  const [five, ten, past, rail, refunded, unpaid] = await Promise.all(
    ["five", "ten", "past", "rail", "refunded", "unpaid"].map((n) => free(n, n === "five" || n === "past" ? "nofollow" : "dofollow")),
  );

  for (const [product, tier] of [[five, 5], [ten, 10]] as const) {
    const p = await purchase(product.name, tier * 100, "PENDING");
    await activatePlacementSlot({ purchaseId: p.id, userId: user.id, productId: product.id, tier });
    await activatePlacementSlot({ purchaseId: p.id, userId: user.id, productId: product.id, tier });
    const d = await details(product.id);
    assert.equal(d.permanentLink, true);
    assert.equal(d.backlinkRel, "dofollow");
    assert.equal(d.audience, "Teams");
    assert.equal(await prisma.featuredSlot.count({ where: { productId: product.id } }), 1);
  }

  // Bought before this rule, with the 30 days already over.
  const ended = new Date(Date.now() - 86_400_000);
  const slot = (productId: string, purchaseId: string, position: "FEATURED" | "RAIL") =>
    prisma.featuredSlot.create({ data: { kind: "PAID", position, productId, purchaseId, startsAt: ended, endsAt: ended } });
  await slot(past.id, (await purchase("past", 500, "PAID")).id, "FEATURED");
  await slot(rail.id, (await purchase("rail", 500, "PAID", "RAIL")).id, "RAIL");
  await slot(refunded.id, (await purchase("refunded", 500, "REFUNDED")).id, "FEATURED");

  await registry["cron.badge-audit"]!.run({} as never);

  for (const p of [five, ten, past]) assert.equal((await details(p.id)).backlinkRel, "dofollow", p.name);
  assert.equal((await details(past.id)).permanentLink, true);
  // The sidebar Spotlight, a refunded purchase and no purchase stay on the badge rule.
  for (const p of [rail, refunded, unpaid]) {
    assert.equal((await details(p.id)).backlinkRel, "nofollow", p.name);
    assert.equal((await details(p.id)).permanentLink, undefined);
  }
});
