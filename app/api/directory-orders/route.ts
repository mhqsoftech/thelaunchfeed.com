import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { lockIntake, ordersPaused } from "@/lib/directory-orders/settings";
import { readOrder } from "@/lib/directory-orders/uploads";
import { packages, pausedMessage } from "@/lib/directory-orders/shared";
import { taskSlots, directoryCheckout, testProducts } from "@/lib/directory-orders/payment";
import { orderInput } from "@/lib/directory-orders/validation";

export async function GET(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  const admin = new URL(request.url).searchParams.has("admin");
  if (admin && !isAdminUser(user)) return new Response(null, { status: 403 });
  const orders = await prisma.directoryOrder.findMany({
    where: admin ? { status: "PAID" } : { ownerId: user.id, OR: [{ sessionId: { not: null } }, { amountCents: 0 }] },
    orderBy: { createdAt: "desc" },
    select: {
      productId: true, id: true, name: true, amountCents: true, quantity: true, paidAt: true, createdAt: true, status: true,
      _count: { select: { tasks: { where: { stage: { in: ["SUBMITTED", "LIVE", "DECLINED"] } } } } },
    },
  });
  const activity = new Map<string, { WORKING: number; BLOCKED: number }>();
  if (admin) {
    const openIds = orders.filter(o => o._count.tasks < o.quantity).map(o => o.id);
    if (openIds.length) {
      const groups = await prisma.directoryTask.groupBy({
        by: ["orderId", "stage"],
        where: { orderId: { in: openIds }, stage: { in: ["BLOCKED", "WORKING"] } },
        _count: true,
      });
      for (const group of groups) {
        if (group.stage !== "WORKING" && group.stage !== "BLOCKED") continue;
        const totals = activity.get(group.orderId) ?? { WORKING: 0, BLOCKED: 0 };
        totals[group.stage] = group._count;
        activity.set(group.orderId, totals);
      }
    }
  }
  return Response.json(orders.map(({ productId, ...order }) => ({
    ...order, test: Object.values(testProducts).includes(productId),
    ...(admin && { working: activity.get(order.id)?.WORKING ?? 0, blocked: activity.get(order.id)?.BLOCKED ?? 0 }),
  })), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user) return Response.json({ error: "Please sign in to order." }, { status });
  const originHeader = request.headers.get("origin");
  if (originHeader && originHeader !== new URL(request.url).origin && originHeader !== process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "")) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const paused = () => Response.json({ error: pausedMessage }, { status: 409 });
  if (await ordersPaused()) return paused();
  if (Number(request.headers.get("content-length")) > 4_300_000) return Response.json({ error: "Use smaller images." }, { status: 413 });
  const payload = await readOrder(request).catch(() => null);
  if (!payload) return Response.json({ error: "Check your images and product details." }, { status: 400 });
  const parsed = orderInput.safeParse(payload.data);
  if (!parsed.success) return Response.json({ error: "Check your product details, links and authorization." }, { status: 400 });
  const { quantity, submissionId, name, websiteUrl, brief, assetUrl } = parsed.data;
  if (submissionId && !await prisma.submission.findFirst({
    where: { id: submissionId, ownerId: user.id }, select: { id: true },
  })) return Response.json({ error: "Submission unavailable." }, { status: 404 });

  const { listing } = parsed.data;
  const screenshots = payload.files.filter(f => f.position).length + (listing?.screenshots?.length ?? 0);
  if (screenshots > 5 || (listing?.logoUrl && payload.files.some(f => !f.position))) {
    return Response.json({ error: "Use one logo and up to five screenshots." }, { status: 400 });
  }
  const admin = isAdminUser(user);
  const checkout = admin ? null : directoryCheckout(quantity);
  if (!admin && !checkout) return Response.json({ error: "Directory checkout is temporarily unavailable." }, { status: 503 });
  const productId = checkout?.productId ?? "admin";
  const amountCents = admin ? 0 : packages.find(p => p.quantity === quantity)!.price * 100;
  const order = await prisma.$transaction(async tx => {
    if (!await lockIntake(tx)) return null;
    return tx.directoryOrder.create({
      data: {
        ownerId: user.id, name, websiteUrl, brief, assetUrl, submissionId, quantity, listing, productId, amountCents,
        assets: payload.files.length ? { create: payload.files } : undefined,
        ...(admin ? { status: "PAID" as const, paidAt: new Date(), tasks: { createMany: { data: taskSlots(quantity) } } } : {}),
      },
      select: { id: true },
    });
  });
  if (!order) return paused();
  if (!checkout) return Response.json({ checkoutUrl: "/directory-orders?order=" + order.id });
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").origin;
  try {
    const session = await checkout.client.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity: 1 }],
      billing_currency: "USD",
      feature_flags: { allow_discount_code: false, allow_currency_selection: false },
      customer: { email: user.email, name: user.name || user.username },
      metadata: { directoryOrderId: order.id },
      return_url: origin + "/directory-orders?order=" + order.id,
      cancel_url: origin + "/directory-orders?order=" + order.id + "&cancelled=1",
    });
    if (!session.checkout_url || !session.session_id) throw new Error("Missing checkout session");
    await prisma.directoryOrder.update({ where: { id: order.id }, data: { sessionId: session.session_id } });
    return Response.json({ checkoutUrl: session.checkout_url });
  } catch {
    await prisma.directoryOrder.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "FAILED" } });
    return Response.json({ error: "Could not start checkout. Please try again." }, { status: 502 });
  }
}
