import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  const { eventId } = await params;
  const event = await prisma.directoryEvent.findFirst({
    where: { id: eventId, task: { order: { ownerId: isAdminUser(user) ? undefined : user.id } } },
    select: { proof: true },
  });
  if (!event?.proof) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(event.proof), {
    headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
