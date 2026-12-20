import { prisma } from "@/lib/db";

export function orderDetails(id: string, ownerId?: string) {
  return prisma.directoryOrder.findFirst({
    where: { id, ownerId },
    select: {
      id: true, name: true, websiteUrl: true, brief: true, assetUrl: true,
      amountCents: true, quantity: true, status: true, createdAt: true, paidAt: true, updatedAt: true,
      owner: { select: { name: true, email: true } },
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
}

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
export type Order = Serialized<NonNullable<Awaited<ReturnType<typeof orderDetails>>>>;
export type Task = Order["tasks"][number];
