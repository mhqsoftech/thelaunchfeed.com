import { prisma } from "@/lib/db";
import { directoryCheckout } from "./payment";
import { ordersPaused } from "./settings";
import { packages } from "./shared";

export type DirectoryReminder = { submissionId: string; name: string; quantity: 50 | 110; price: number };

// One setting per launch: the directory package its maker picked but hasn't paid for.
const prefix = "directory.wanted.";

/** Saves the package picked with a launch. No quantity means it was declined or not wanted. */
export async function rememberDirectories(ownerId: string, submissionId: string, quantity: number) {
  const owned = await prisma.submission.findFirst({ where: { id: submissionId, ownerId }, select: { id: true } });
  if (!owned) return false;
  const key = prefix + submissionId;
  if (quantity) await prisma.appSetting.upsert({ where: { key }, create: { key, value: quantity }, update: { value: quantity } });
  else await prisma.appSetting.deleteMany({ where: { key } });
  return true;
}

export async function wantedDirectories(submissionId: string) {
  const saved = await prisma.appSetting.findUnique({ where: { key: prefix + submissionId } });
  return packages.find((p) => p.quantity === saved?.value)?.quantity ?? 0;
}

/** Packages picked with a queued or live launch and never paid for. Unpaid launches are finished from My Drafts first. */
export async function directoryReminders(ownerId: string, admin = false): Promise<DirectoryReminder[]> {
  const launches = await prisma.submission.findMany({
    where: { ownerId, status: { in: ["SCHEDULED", "PUBLISHED"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true },
  });
  if (!launches.length) return [];
  const saved = await prisma.appSetting.findMany({ where: { key: { in: launches.map((l) => prefix + l.id) } } });
  if (!saved.length || await ordersPaused()) return [];
  const ordered = await prisma.directoryOrder.findMany({
    where: { ownerId, submissionId: { in: launches.map((l) => l.id) }, status: { in: ["PAID", "REFUNDED"] } },
    select: { submissionId: true },
  });
  return launches.flatMap(({ id, name }) => {
    const plan = packages.find((p) => p.quantity === saved.find((s) => s.key === prefix + id)?.value);
    if (!plan || ordered.some((o) => o.submissionId === id)) return [];
    if (!admin && !directoryCheckout(plan.quantity)) return [];
    return [{ submissionId: id, name, quantity: plan.quantity, price: admin ? 0 : plan.price }];
  });
}
