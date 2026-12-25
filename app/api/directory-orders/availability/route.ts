import { z } from "zod";
import { prisma } from "@/lib/db";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { cmsKey, mailId, pauseKey, ordersPaused, readSettings, templateKey } from "@/lib/directory-orders/settings";
import { cmsUpdate, mailInput } from "@/lib/directory-orders/validation";

const update = z.union([
  cmsUpdate,
  z.object({ paused: z.boolean() }).strict(),
  z.object({ automatic: z.boolean() }).strict(),
  z.object({ template: mailInput }).strict(),
]);

export async function GET() {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  if (!isAdminUser(user)) return Response.json({ paused: await ordersPaused() }, { headers: { "Cache-Control": "private, no-store" } });
  return Response.json(await readSettings(), { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const result = update.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: "Check the email address or template fields." }, { status: 400 });
  const data = result.data;
  if ("cmsInviteEmail" in data) {
    const value = data.cmsInviteEmail;
    if (value === null) await prisma.appSetting.deleteMany({ where: { key: cmsKey } });
    else await prisma.appSetting.upsert({ where: { key: cmsKey }, create: { key: cmsKey, value }, update: { value } });
  } else if ("automatic" in data) {
    await prisma.automationRule.upsert({
      where: { templateId: mailId },
      create: { templateId: mailId, trigger: "directory-complete", enabled: data.automatic },
      update: { enabled: data.automatic },
    });
  } else {
    const [key, value] = "paused" in data ? [pauseKey, data.paused] as const : [templateKey, data.template] as const;
    await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  return GET();
}
