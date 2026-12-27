import type { User } from "@prisma/client";
import type { UserSession } from "@/app/data";
import { isAdminUser } from "@/lib/auth";

/** The signed-in person as the browser keeps them (getStoredSession in app/data.ts). */
export function toUserSession(u: User, upvotedProductIds: string[]): UserSession {
  const initials = (u.name || u.email)
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return {
    id: u.id,
    name: u.name || u.username,
    handle: `@${u.username}`,
    email: u.email,
    role: isAdminUser(u) ? "admin" : "founder",
    avatar: initials || "U",
    image: u.image,
    title: u.title || "",
    bio: u.bio || "",
    revenue: "",
    website: u.websiteUrl || "",
    twitter: u.twitterHandle || "",
    github: u.githubHandle || "",
    apiKey: "",
    savedProductIds: u.savedProductIds ?? [],
    upvotedProductIds,
    subscriptions: [],
  };
}
