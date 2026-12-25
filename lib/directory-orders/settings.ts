import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { defaultMail, type DirectorySettings } from "./shared";
import { cmsEmail, mailInput } from "./validation";

export const cmsKey = "DIRECTORY_CMS_INVITE_EMAIL";

export function resolveCmsRecipient(value: unknown, fallback: string | undefined) {
  const cmsInviteEmail = cmsEmail.safeParse(value === undefined ? fallback : value).data ?? "";
  const cmsSource = !cmsInviteEmail ? "off" : value === undefined ? "environment" : "dashboard";
  return { cmsInviteEmail, cmsSource } as const;
}

export async function cmsRecipient(db: Prisma.TransactionClient = prisma) {
  const saved = await db.appSetting.findUnique({ where: { key: cmsKey } });
  return resolveCmsRecipient(saved?.value, process.env.DIRECTORY_CMS_INVITE_EMAIL);
}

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
  const [cms, paused, rule, saved] = await Promise.all([
    cmsRecipient(db),
    ordersPaused(db), db.automationRule.findUnique({ where: { templateId: mailId } }),
    db.appSetting.findUnique({ where: { key: templateKey } }),
  ]);
  return { ...cms, paused, automatic: rule?.enabled ?? true, template: mailInput.safeParse(saved?.value).data ?? defaultMail };
}
