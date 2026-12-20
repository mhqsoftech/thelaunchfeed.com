import type { DirectoryOrder } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getDodoClient } from "@/lib/dodopayments";

export const brand = "brnd_0NlVQPvgwOhOkkI16es1A";
export const testProducts = {
  50: "pdt_0NuUlKdLygRYFGVVGeReg",
  110: "pdt_0NuUlKegLW294eSGqYAwe",
};

export function testClient() {
  return process.env.DODO_PAYMENTS_ENV === "test_mode" ? getDodoClient() : null;
}

// Both callbacks use the saved session, never a payment id supplied in a URL.
export async function reconcileOrder(order: DirectoryOrder) {
  if (!order.sessionId || order.status === "REFUNDED") return false;
  const client = testClient();
  if (!client) throw new Error("Test checkout is unavailable");
  const session = await client.checkoutSessions.retrieve(order.sessionId);
  if (!session.payment_id) return false;
  const payment = await client.payments.retrieve(session.payment_id);
  const cart = payment.product_cart;
  if (
    payment.checkout_session_id !== order.sessionId ||
    payment.metadata?.directoryOrderId !== order.id ||
    payment.brand_id !== brand || payment.currency !== "USD" ||
    payment.total_amount !== order.amountCents ||
    cart?.length !== 1 || cart[0].quantity !== 1 || cart[0].product_id !== order.productId
  ) return false;

  if (payment.refund_status === "full") {
    await prisma.directoryOrder.updateMany({
      where: { id: order.id, sessionId: order.sessionId },
      data: { status: "REFUNDED", paymentId: payment.payment_id },
    });
    return false;
  }
  if (payment.status !== "succeeded") return false;
  return activateOrder(order.id, payment.payment_id);
}

export function taskSlots(quantity: number) {
  return Array.from({ length: quantity }, (_, i) => ({ position: i + 1 }));
}

async function activateOrder(id: string, paymentId: string) {
  return prisma.$transaction(async tx => {
    const changed = await tx.directoryOrder.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PAID", paymentId, paidAt: new Date() },
    });
    if (!changed.count) {
      // A concurrent webhook or browser return may already have won.
      return !!await tx.directoryOrder.findFirst({ where: { id, status: "PAID", paymentId }, select: { id: true } });
    }
    const { quantity } = await tx.directoryOrder.findUniqueOrThrow({ where: { id } });
    // Leave destinations open for manual matching. An AI-only site, for
    // instance, would be inappropriate for many products.
    await tx.directoryTask.createMany({
      data: taskSlots(quantity).map(slot => ({ ...slot, orderId: id })),
    });
    return true;
  });
}
