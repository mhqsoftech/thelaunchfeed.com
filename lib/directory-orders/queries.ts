import { listingInput } from "./validation";
import { prisma } from "@/lib/db";

export async function orderDetails(id: string, ownerId?: string) {
  const order = await prisma.directoryOrder.findFirst({
    where: { id, ownerId },
    select: {
      id: true, name: true, websiteUrl: true, brief: true, assetUrl: true,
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
  const { completionLogId, listing, ...details } = order;
  const mail = completionLogId && !ownerId ? await prisma.emailLog.findUnique({
    where: { id: completionLogId }, select: { status: true, sentAt: true },
  }) : null;
  return { ...details, listing: listingInput.safeParse(listing).data, mail };
}

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
export type Order = Serialized<NonNullable<Awaited<ReturnType<typeof orderDetails>>>>;
export type Task = Order["tasks"][number];
