import "server-only";
import { prisma } from "@/lib/db";

/**
 * Everything the admin Overview shows, and nothing more: the page waits for
 * this, so it counts rows instead of loading them. Callers check the admin.
 */
export async function loadAdminOverview() {
  const now = new Date();
  const [queue, orders, products, top, users, featured, rotating, rail, categories] = await Promise.all([
    // The preview drawer shows the whole submission, as in listSubmissions().
    prisma.submission.findMany({
      where: { status: "SCHEDULED" },
      orderBy: { scheduledFor: "asc" },
      include: {
        category: { select: { name: true, slug: true } },
        owner: { select: { username: true, image: true, emailVerified: true, createdAt: true } },
      },
    }),
    prisma.directoryOrder.count({
      where: { status: "PAID", tasks: { some: { stage: { in: ["QUEUED", "WORKING", "BLOCKED"] } } } },
    }),
    prisma.product.aggregate({ where: { status: "LIVE" }, _count: true, _sum: { voteCount: true } }),
    prisma.product.findMany({
      where: { status: "LIVE" },
      orderBy: { voteCount: "desc" },
      take: 5,
      select: { id: true, slug: true, name: true, voteCount: true },
    }),
    prisma.user.count(),
    prisma.featuredSlot.count({ where: { position: "FEATURED" } }),
    prisma.featuredSlot.count({ where: { position: "ROTATING" } }),
    prisma.featuredSlot.count({ where: { position: "RAIL", OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }),
    prisma.category.count(),
  ]);

  return {
    queue,
    orders,
    products: products._count,
    votes: products._sum.voteCount ?? 0,
    top: top.map(({ voteCount, ...p }) => ({ ...p, votes: voteCount })),
    users,
    slots: { featured, rotating, rail },
    categories,
  };
}

export type AdminOverview = Awaited<ReturnType<typeof loadAdminOverview>>;
