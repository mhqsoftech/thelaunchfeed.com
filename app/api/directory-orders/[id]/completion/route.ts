import { prisma } from "@/lib/db";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { mailInput } from "@/lib/directory-orders/validation";
import { queueCompletion } from "@/lib/directory-orders/completion";
import { kick } from "@/lib/jobs/queue";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  const { id } = await params;
  const template = mailInput.safeParse(await request.json().catch(() => null));
  if (!template.success) return Response.json({ error: "Check the message and placeholders." }, { status: 400 });
  const state = await prisma.$transaction(tx => queueCompletion(tx, id, template.data));
  if (state !== "queued") return Response.json({ error: state === "seed" ? "Sample accounts cannot receive email."
    : state === "already_sent" ? "This email is already queued or sent." : "Finish all submissions and attach proof first." }, { status: 409 });
  kick();
  return Response.json({ queued: true });
}
