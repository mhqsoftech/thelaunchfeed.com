import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { defaultMail, type DirectorySettings } from "./shared";
import { mailInput } from "./validation";

export const pauseKey = "directory.orders.paused";
export const templateKey = "directory.completion.template";
export const mailId = "directory-complete";

export async function ordersPaused(db: Prisma.TransactionClient = prisma) {
  return (await db.appSetting.findUnique({ where: { key: pauseKey } }))?.value === true;
}

// Serialize a new order's acceptance with the admin's pause action. The insert
// covers the first order before the admin has ever toggled availability.
export async function lockIntake(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`INSERT INTO "AppSetting" ("key", "value", "updatedAt")
    VALUES (${pauseKey}, 'false'::jsonb, now()) ON CONFLICT ("key") DO NOTHING`;
  const [row] = await tx.$queryRaw<{ value: boolean }[]>`SELECT "value" FROM "AppSetting" WHERE "key" = ${pauseKey} FOR SHARE`;
  return row.value === false;
}

export async function readSettings(db: Prisma.TransactionClient = prisma): Promise<DirectorySettings> {
  const [paused, rule, saved] = await Promise.all([
    ordersPaused(db), db.automationRule.findUnique({ where: { templateId: mailId } }),
    db.appSetting.findUnique({ where: { key: templateKey } }),
  ]);
  return { paused, automatic: rule?.enabled ?? true, template: mailInput.safeParse(saved?.value).data ?? defaultMail };
}
