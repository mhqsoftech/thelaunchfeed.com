import { previousDomains } from "./history";
import { testProducts } from "./payment";
import { listingInput } from "./validation";
import { prisma } from "@/lib/db";

export async function orderDetails(id: string, ownerId?: string) {
  const order = await prisma.directoryOrder.findFirst({
    where: { id, ownerId },
    select: {
      id: true, productId: true, name: true, websiteUrl: true, brief: true, assetUrl: true,
      listing: true, completionLogId: true,
      assets: { select: { id: true, position: true }, orderBy: { position: "asc" } },
      amountCents: true, quantity: true, status: true, createdAt: true, paidAt: true, updatedAt: true,
      owner: { select: { name: true, username: true, email: true } },
      tasks: {
        orderBy: { position: "asc" },
        include: {
          events: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true, stage: true, domain: true, note: true,
              hasProof: true, listingUrl: true, createdAt: true,
            },
          },
        },
      },
    },
  });
  if (!order) return null;
  const { completionLogId, listing, productId, ...details } = order;
  const mail = completionLogId && !ownerId ? await prisma.emailLog.findUnique({
    where: { id: completionLogId }, select: { status: true, sentAt: true },
  }) : null;
  const prior = !ownerId ? await previousDomains(order) : [];
  const metrics = !ownerId ? await prisma.appSetting.findMany({
    where:{key:{in:order.tasks.map(task=>"directory.visits."+task.id)}},
  }) : [];
  const traffic: Record<string, number> = Object.fromEntries(metrics.map(row=>[row.key.slice("directory.visits.".length),Number(row.value)]));
  return { ...details, prior, traffic, test: Object.values(testProducts).includes(productId), listing: listingInput.safeParse(listing).data, mail };
}

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
export type Order = Serialized<NonNullable<Awaited<ReturnType<typeof orderDetails>>>>;
export type Task = Order["tasks"][number];
