import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { packages } from "@/lib/directory-orders/shared";
import { taskSlots, testClient, testProducts } from "@/lib/directory-orders/payment";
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
      id: true, name: true, amountCents: true, quantity: true, createdAt: true, status: true,
      _count: { select: { tasks: { where: { stage: { in: ["SUBMITTED", "LIVE", "DECLINED"] } } } } },
    },
  });
  return Response.json(orders, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user) return Response.json({ error: "Admin access required." }, { status });
  const parsed = orderInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Check your product details, links and authorization." }, { status: 400 });
  const { quantity, submissionId, name, websiteUrl, brief, assetUrl } = parsed.data;
  if (submissionId && !await prisma.submission.findFirst({
    where: { id: submissionId, ownerId: user.id }, select: { id: true },
  })) return Response.json({ error: "Submission unavailable." }, { status: 404 });

  const details = { ownerId: user.id, name, websiteUrl, brief, assetUrl, submissionId, quantity };
  if (isAdminUser(user)) {
    const order = await prisma.directoryOrder.create({
      data: {
        ...details, productId: "admin", amountCents: 0, status: "PAID", paidAt: new Date(),
        tasks: { createMany: { data: taskSlots(quantity) } },
      },
    });
    return Response.json({ checkoutUrl: "/directory-orders?order=" + order.id });
  }

  const client = testClient();
  if (!client) return Response.json({ error: "Dodo test checkout is unavailable. A test API key and test mode are required." }, { status: 503 });
  const productId = testProducts[quantity];
  const amountCents = packages.find(p => p.quantity === quantity)!.price * 100;
  const order = await prisma.directoryOrder.create({
    data: { ...details, productId, amountCents },
  });
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").origin;
  try {
    const session = await client.checkoutSessions.create({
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
    return Response.json({ error: "Could not start test checkout. Please try again." }, { status: 502 });
  }
}
