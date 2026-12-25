import type { Prisma } from "@prisma/client";
import { Resend } from "resend";
import { prisma } from "@/lib/db";
import { renderEmail } from "@/lib/email/layout";
import { enqueue } from "@/lib/jobs/queue";
import { fillTemplate, type MailTemplate } from "./shared";
import { readReport, reportFilename } from "./report";
import { readSettings, mailId } from "./settings";

// Called inside the same transaction as the final proof. Both manual and
// automatic requests acquire the order lock before deciding who may send.
export async function queueCompletion(tx: Prisma.TransactionClient, id: string, manual?: MailTemplate) {
  await tx.$queryRaw`SELECT id FROM "DirectoryOrder" WHERE id=${id} FOR UPDATE`;
  const order = await tx.directoryOrder.findUnique({
    where: { id }, select: {
      name: true, quantity: true, status: true, completionLogId: true,
      owner: { select: { id: true, name: true, email: true, username: true, isSeed: true } },
      _count: { select: { tasks: { where: {
        stage: { in: ["SUBMITTED", "LIVE", "DECLINED"] }, events: { some: { hasProof: true, proof: { not: null }, stage: { in: ["SUBMITTED", "LIVE", "DECLINED"] } } },
      } } } },
    },
  });
  if (!order || order.status !== "PAID" || order._count.tasks !== order.quantity) return "incomplete";
  if (order.owner.isSeed) return "seed";
  if (order.completionLogId) {
    const last = await tx.emailLog.findUnique({ where: { id: order.completionLogId }, select: { status: true } });
    if (!manual || !last || (last.status !== "SKIPPED" && last.status !== "FAILED")) return "already_sent";
  }
  const settings = await readSettings(tx);
  if (!manual && !settings.automatic) return "paused";
  const { subject, body } = fillTemplate(manual ?? settings.template, {
    name: order.owner.name || order.owner.username, product: order.name, quantity: order.quantity,
  });
  const { html, text } = renderEmail({
    preheader: subject, heading: "Directory submissions complete", eyebrow: "The Launch Feed",
    intro: [...body.split(/\n+/).filter(Boolean), ...(order.quantity === 110 ? [
      "Your attached CSV lists all 110 submissions. Sign in to The Launch Feed with your order account to open the screenshot links.",
    ] : [])],
    details: [["Product", order.name], ["Submitted", String(order.quantity)]],
    cta: { label: "View submissions and proof", url: "/directory-orders?order=" + encodeURIComponent(id) },
    reason: "You’re receiving this update because you ordered directory submissions on The Launch Feed.",
  });
  const log = await tx.emailLog.create({ data: {
    templateId: mailId, triggerEvent: manual ? "manual" : mailId, subject, html,
    toEmail: order.owner.email, toUserId: order.owner.id, meta: { orderId: id, text },
  } });
  await tx.directoryOrder.update({ where: { id }, data: { completionLogId: log.id } });
  await enqueue("directory.complete", { id, logId: log.id }, { priority: 100, dedupeKey: "completion:" + log.id }, tx);
  return "queued";
}

export async function deliverCompletion({ id, logId }: { id: string; logId: string }) {
  const log = await prisma.emailLog.findFirst({ where: { id: logId, templateId: mailId, status: "QUEUED" } });
  if (!log) return { skipped: true };
  const order = await prisma.directoryOrder.findFirst({
    where: { id, completionLogId: logId, status: "PAID", ownerId: log.toUserId ?? "", owner: { email: log.toEmail, isSeed: false } },
    select: { id: true, quantity: true, ownerId: true },
  });
  const disabled = log.triggerEvent !== "manual" && !(await readSettings()).automatic;
  const finish = async (data: Prisma.EmailLogUpdateInput) => {
    await prisma.$transaction([
      prisma.emailLog.update({ where: { id: logId }, data }),
      prisma.directoryOrder.updateMany({ where: { id, completionLogId: logId }, data: { updatedAt: new Date() } }),
    ]);
  };
  if (!order || disabled) {
    await finish({ status: "SKIPPED", errorMessage: disabled ? "Automatic completion email paused" : "Order or recipient changed" });
    return { skipped: true };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    await finish({ status: "FAILED", errorMessage: "Email delivery is not configured" });
    return { delivered: false };
  }
  const csv = order.quantity === 110 ? await readReport(prisma, id, order.ownerId, log.createdAt) : null;
  if (order.quantity === 110 && !csv) {
    await finish({ status: "FAILED", errorMessage: "Incomplete directory proof report. Review all 110 submissions before sending." });
    return { delivered: false };
  }
  const result = await new Resend(key).emails.send({
    ...(csv && { attachments: [{ filename: reportFilename, content: Buffer.from(csv, "utf8").toString("base64"), contentType: "text/csv" }] }),
    from: process.env.EMAIL_FROM || "The Launch Feed <hi@thelaunchfeed.com>",
    to: log.toEmail, subject: log.subject, html: log.html!, text: (log.meta as { text: string }).text,
  }, { idempotencyKey: "directory-complete-" + logId });
  if (result.error) {
    await finish({ status: "FAILED", errorMessage: result.error.message });
    return { delivered: false };
  }
  await finish({ status: "SENT", sentAt: new Date(), providerId: result.data.id });
  return { delivered: true };
}
