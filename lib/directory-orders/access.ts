import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function directoryAccess() {
  const session = await getCurrentUser();
  if (!session) return { user: null, status: 401 } as const;

  // Fetch only the fields used by directory endpoints.
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, email: true, role: true, name: true, username: true },
  });
  if (!user) return { user: null, status: 403 } as const;
  return { user, status: 200 } as const;
}
