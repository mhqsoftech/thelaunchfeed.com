import { z } from "zod";
import { prisma } from "@/lib/db";

// Server-owned AppSetting rows, keyed by immutable user ID, survive sign-out
// and email/username changes. Retain the cutoff when restoring access so
// sessions issued before the ban remain invalid.
export const accessPrefix = "moderation.access.";
export const accessKey = (userId: string) => accessPrefix + userId;
export const accessRecord = z.object({
  banned: z.boolean(),
  actorId: z.string(),
  reason: z.string().max(500),
});

export function blocksSession(
  row: { value: unknown; updatedAt: Date } | null,
  issuedAt?: Date,
) {
  if (!row) return false;
  const record = accessRecord.parse(row.value);
  return record.banned || (issuedAt !== undefined && !(issuedAt > row.updatedAt));
}

export async function isAccessBlocked(userId: string, issuedAt?: Date) {
  const row = await prisma.appSetting.findUnique({
    where: { key: accessKey(userId) },
    select: { value: true, updatedAt: true },
  });
  return blocksSession(row, issuedAt);
}
