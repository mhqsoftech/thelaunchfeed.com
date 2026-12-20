import "server-only";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Keep the service private until Dodo reviews the manual submission packages.
// An API key or a switch to live mode must never enable public access.
export async function directoryAccess() {
  const session = await getCurrentUser();
  if (!session) return { user: null, status: 401 } as const;
  if (!isAdminUser(session)) return { user: null, status: 403 } as const;

  // Re-check privileges because the shared session cache can outlive a role change.
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, email: true, role: true, name: true, username: true },
  });
  if (!user || !isAdminUser(user)) return { user: null, status: 403 } as const;
  return { user, status: 200 } as const;
}
