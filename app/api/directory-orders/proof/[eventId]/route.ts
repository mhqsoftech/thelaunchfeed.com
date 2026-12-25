import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { user, status } = await directoryAccess();
  const { eventId } = await params;
  if (!user && status === 401 && new URL(request.url).searchParams.get("view") === "1") {
    const dest = "/api/directory-orders/proof/" + encodeURIComponent(eventId);
    return new Response(null, { status: 303, headers: {
      Location: "/login?redirect=" + encodeURIComponent(dest), "Cache-Control": "private, no-store",
    } });
  }
  if (!user) return new Response(null, { status });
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
