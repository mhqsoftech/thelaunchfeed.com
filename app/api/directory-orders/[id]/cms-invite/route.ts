import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isSimulation } from "@/lib/directory-orders/history";
import { listingInput } from "@/lib/directory-orders/validation";
import { cmsRecipient } from "@/lib/directory-orders/settings";

// The CMS handles the invitation. Never collect an invitation URL or access token here.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  const { id } = await params;
  const order = await prisma.directoryOrder.findFirst({
    where: {
      id, status: "PAID", ownerId: isAdminUser(user) ? undefined : user.id,
      tasks: { some: { stage: { in: ["QUEUED", "WORKING", "BLOCKED"] } } },
    },
    select: { listing: true, productId: true },
  });
  if (!order || isSimulation(order.productId) || !listingInput.safeParse(order.listing).data?.footerHelp)
    return new Response(null, { status: 404 });
  const { cmsInviteEmail } = await cmsRecipient();
  return Response.json({ email: cmsInviteEmail || null }, { headers: { "Cache-Control": "private, no-store" } });
}
