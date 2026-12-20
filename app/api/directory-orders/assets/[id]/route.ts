import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  const { id } = await params;
  const asset = await prisma.directoryAsset.findFirst({
    where: { id, order: { ownerId: isAdminUser(user) ? undefined : user.id } },
    select: { position: true, image: true },
  });
  if (!asset) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(asset.image), { headers: {
    "Content-Type": asset.position ? "image/jpeg" : "image/png",
    "Content-Disposition": `inline; filename="${asset.position ? `screenshot-${asset.position}.jpg` : "logo.png"}"`,
    "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff",
  } });
}
