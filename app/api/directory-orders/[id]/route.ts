import { queueCompletion } from "@/lib/directory-orders/completion";
import { kick } from "@/lib/jobs/queue";
import { z } from "zod";
import sharp from "sharp";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { orderDetails } from "@/lib/directory-orders/queries";
import { reconcileOrder } from "@/lib/directory-orders/payment";
import { stages, submitted } from "@/lib/directory-orders/shared";
import { webUrl } from "@/lib/directory-orders/validation";
import catalog from "@/lib/directory-orders/catalog.json";

type Context = { params: Promise<{ id: string }> };
const error = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function GET(request: Request, context: Context) {
  const { user, status } = await directoryAccess();
  if (!user) return error("Admin access required.", status);
  const { id } = await context.params;
  const ownerId = isAdminUser(user) ? undefined : user.id;
  const since = new URL(request.url).searchParams.get("since");
  if (since) {
    const summary = await prisma.directoryOrder.findFirst({ where: { id, ownerId }, select: { updatedAt: true } });
    if (summary?.updatedAt.toISOString() === since) return new Response(null, { status: 204 });
  }
  const order = await orderDetails(id, ownerId);
  return order ? Response.json(order, { headers: { "Cache-Control": "private, no-store" } }) : error("Order unavailable.", 404);
}

export async function POST(_request: Request, context: Context) {
  const { user, status } = await directoryAccess();
  if (!user) return error("Admin access required.", status);
  const { id } = await context.params;
  const order = await prisma.directoryOrder.findFirst({ where: { id, ownerId: user.id } });
  if (!order) return error("Order unavailable.", 404);
  if (order.status === "PENDING") {
    try {
      await reconcileOrder(order);
    } catch {
      return error("Could not check payment. Try again shortly.", 502);
    }
  }
  return Response.json({ checked: true });
}

const update = z.object({
  taskId: z.string().min(1),
  version: z.coerce.number().int().nonnegative(),
  domain: z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/),
  stage: z.enum(Object.keys(stages) as [keyof typeof stages, ...(keyof typeof stages)[]]),
  note: z.string().trim().max(1000),
  listingUrl: z.union([webUrl, z.literal("")]),
  checked: z.literal("yes"),
});

export async function PATCH(request: Request, context: Context) {
  const { user, status } = await directoryAccess();
  if (!user) return error("Admin access required.", status);
  if (!isAdminUser(user)) return error("Admin access required.", 403);
  if (Number(request.headers.get("content-length")) > 4_100_000) return error("Use an image under 4 MB.", 413);
  const form = await request.formData().catch(() => null);
  const parsed = form && update.safeParse(Object.fromEntries(form));
  if (!parsed?.success) return error("Check the directory, listing URL and eligibility confirmation.");
  const { taskId, version, stage, note, listingUrl } = parsed.data;
  const domain = parsed.data.domain.replace(/^www\./, "");
  if (!catalog.some(row => row.domain === domain) && form?.get("custom") !== "yes") return error("Choose a directory.");
  const { id } = await context.params;
  const task = await prisma.directoryTask.findFirst({ where: { id: taskId, orderId: id, order: { status: "PAID" } } });
  if (!task) return error("Paid order required.", 404);
  if (submitted(task.stage) && (!submitted(stage) || domain !== task.domain)) {
    return error("A submitted directory must retain its proof and destination.");
  }
  if (stage === "LIVE" && !listingUrl) return error("Add a public listing link.");
  if (["BLOCKED", "DECLINED"].includes(stage) && !note) return error("Explain the issue to the customer.");

  const file = form?.get("proof");
  let proof: Uint8Array<ArrayBuffer> | undefined;
  if (file instanceof File && file.size) {
    if (file.size > 4_000_000) return error("Use an image under 4 MB.", 413);
    try {
      const image = sharp(new Uint8Array(await file.arrayBuffer()), { limitInputPixels: 25000000 });
      const metadata = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format) || (metadata.pages ?? 1) > 1) {
        return error("Use a single PNG, JPEG or WebP screenshot.");
      }
      proof = new Uint8Array(await image.rotate().resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer());
    } catch {
      return error("The screenshot could not be read.");
    }
  }
  if (submitted(stage) && !submitted(task.stage) && !proof) return error("Attach a submission screenshot first.");

  try {
    const mail = await prisma.$transaction(async tx => {
      await tx.directoryOrder.update({ where: { id, status: "PAID" }, data: { updatedAt: new Date() } });
      await tx.directoryTask.update({
        where: { id: taskId, orderId: id, version },
        data: {
          domain, stage, version: { increment: 1 },
          events: { create: { actorId: user.id, stage, domain, note, listingUrl: listingUrl || null, hasProof: !!proof, proof } },
        },
      });
      if (submitted(stage) && !submitted(task.stage)) return queueCompletion(tx, id);
    });
    if (mail === "queued") kick();
    return Response.json({ saved: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "P2002") return error("This directory is already in the batch.", 409);
    if (code === "P2025") return error("The order changed. Reload before saving.", 409);
    throw e;
  }
}
