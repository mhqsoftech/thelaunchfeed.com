import { cache } from "react";
import { headers, cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { isAccessBlocked } from "@/lib/account-access";
import { auth } from "@/lib/better-auth";
import { appSessionTokens, readSessionCookie } from "@/lib/session-cookies";
import type { User } from "@prisma/client";

/**
 * Session helpers used by server components, server actions, and route
 * handlers. Better Auth is the source of truth — auth.api.getSession
 * reads the cookie and returns a { user, session } pair (or null).
 */

// Only deduplicate within a single request. A cross-request token cache can
// return a revoked session on another server after an admin bans the account.
export const resolveCurrentUser = cache(async function resolveCurrentUser(): Promise<User | null> {
  const token = readSessionCookie(await cookies());
  if (!token) return null;

  const h = await headers();
  const result = await auth.api.getSession({ headers: h }).catch(() => null);
  if (result?.user?.id) {
    const [user, blocked] = await Promise.all([
      prisma.user.findUnique({ where: { id: result.user.id } }),
      isAccessBlocked(result.user.id, result.session.createdAt),
    ]);
    return blocked ? null : user;
  }

  // Preserve existing first-party sessions. Only a valid, unexpired token
  // can match here. A session ID alone is never a login credential.
  const tokens = appSessionTokens(token);
  if (!tokens.length) return null;
  const session = await prisma.session.findFirst({
    where: { token: { in: tokens }, expiresAt: { gt: new Date() } },
    include: { user: true },
    orderBy: { createdAt: "desc" },
  });
  if (!session?.user || await isAccessBlocked(session.user.id, session.createdAt)) return null;
  return session.user;
});

export async function getCurrentUser(): Promise<User | null> {
  try {
    return await resolveCurrentUser();
  } catch (err) {
    console.warn("[auth:getCurrentUser] error resolving session:", err);
    return null;
  }
}

export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) throw new Error("UNAUTHENTICATED");
  return u;
}

export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (!isAdminUser(u)) throw new Error("FORBIDDEN");
  return u;
}

/** The one definition of an admin: the ADMIN role, or the ADMIN_EMAIL account. */
export function isAdminUser(u: Pick<User, "role" | "email">): boolean {
  return u.role === "ADMIN" || isAdminEmail(u.email);
}

export function isAdminEmail(email: string): boolean {
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!admin) return false;
  return email.trim().toLowerCase() === admin;
}

/** True when auth environment is configured. Used only for UX gates. */
export const isAuthConfigured = true;
