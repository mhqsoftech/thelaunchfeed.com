import type { DirectoryOrder } from "@prisma/client";
import { prisma } from "@/lib/db";
import DodoPayments from "dodopayments";
import { packages } from "./shared";

export const brand = "brnd_0NlVQPvgwOhOkkI16es1A";
export const testProducts = {
  50: "pdt_0NuUlKdLygRYFGVVGeReg",
  110: "pdt_0NuUlKegLW294eSGqYAwe",
};

// Directory checkout stays in test mode even when launch placements are live.
// Only reuse credentials when the two integrations target the same environment.
export function directoryMode() {
  return process.env.DODO_DIRECTORY_ENV === "live_mode" ? "live_mode" : "test_mode";
}

function sameEnvironment() {
  const env = process.env.DODO_PAYMENTS_ENV;
  return directoryMode() === "test_mode" ? env === "test_mode"
    : ["live_mode", "live", "production"].includes(env ?? "");
}

export function directoryWebhookSecret() {
  return process.env.DODO_DIRECTORY_WEBHOOK_SECRET || (sameEnvironment()
    ? process.env.DODO_PAYMENTS_WEBHOOK_SECRET || process.env.DODO_WEBHOOK_SECRET : undefined);
}

export function directoryCheckout(quantity: 50 | 110) {
  const environment = directoryMode();
  const test = environment === "test_mode";
  const bearerToken = process.env.DODO_DIRECTORY_API_KEY || (sameEnvironment() ? process.env.DODO_PAYMENTS_API_KEY : undefined);
  const productId = test ? testProducts[quantity] : process.env[`DODO_DIRECTORY_PRODUCT_ID_${quantity}`]?.trim();
  const brandId = test ? brand : process.env.DODO_DIRECTORY_BRAND_ID?.trim();
  if (!bearerToken || !brandId || !productId || (!test && (
    !directoryWebhookSecret() || Object.values(testProducts).includes(productId) ||
    process.env.DODO_DIRECTORY_PRODUCT_ID_50?.trim() === process.env.DODO_DIRECTORY_PRODUCT_ID_110?.trim()
  ))) return null;
  return { productId, brandId, client: new DodoPayments({ bearerToken, environment }) };
}

// Both callbacks use the saved session, never a payment id supplied in a URL.
export async function reconcileOrder(order: DirectoryOrder) {
  if (!order.sessionId || order.status === "REFUNDED") return false;
  const plan = packages.find(p => p.quantity === order.quantity);
  if (!plan || order.amountCents !== plan.price * 100) return false;
  const checkout = directoryCheckout(plan.quantity);
  if (!checkout || checkout.productId !== order.productId) throw new Error("Directory checkout is unavailable");
  const { client, brandId } = checkout;
  const session = await client.checkoutSessions.retrieve(order.sessionId);
  if (!session.payment_id) return false;
  const payment = await client.payments.retrieve(session.payment_id);
  const cart = payment.product_cart;
  if (
    payment.payment_id !== session.payment_id || payment.checkout_session_id !== order.sessionId ||
    payment.metadata?.directoryOrderId !== order.id ||
    payment.brand_id !== brandId || payment.currency !== "USD" ||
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
