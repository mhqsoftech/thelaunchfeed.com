import { founderHandle } from "@/lib/founder-links";
import { cache } from "react";
import { prisma } from "@/lib/db";

// Request-scoped only. A process-wide cache could continue serving a hidden
// profile, or a founder's old revenue settings, to the next visitor.
export const getPublicProfile = cache(async function getPublicProfile(rawSlug: string, viewerId?: string) {
  const username = rawSlug.trim().replace(/^@/, "");
  if (!username) return null;
  const published = { status: "LIVE" as const, launchedAt: { lte: new Date() } };
  return prisma.user.findFirst({
    where: {
      username: { equals: username, mode: "insensitive" },
      OR: [
        { isProfilePublic: true, products: { some: published } },
        ...(viewerId ? [{ id: viewerId }] : []),
      ],
    },
    select: {
      id: true, username: true, name: true, title: true, image: true, bio: true,
      websiteUrl: true, twitterHandle: true, githubHandle: true,
      createdAt: true, showRevenuePublic: true,
      _count: { select: { votes: true } },
      products: {
        where: published,
        orderBy: { launchedAt: "desc" },
        select: {
          id: true, slug: true, name: true, tagline: true, logoUrl: true,
          commentCount: true, voteCount: true, launchedAt: true,
          category: { select: { slug: true, name: true } },
        },
      },
    },
  });
});

export async function getSuggestedFounders(excludeUsername: string, limit = 6) {
  const published = { status: "LIVE" as const, launchedAt: { lte: new Date() } };
  const users = await prisma.user.findMany({
    where: { isProfilePublic: true, username: { notIn: [excludeUsername, ""] }, products: { some: published } },
    take: limit,
    orderBy: { createdAt: "desc" },
    select: {
      username: true, name: true, image: true, bio: true, title: true,
    },
  });
  return users.filter(u => founderHandle(u.username)).map(u => ({
    username: u.username, name: u.name || u.username, image: u.image,
    bio: founderExcerpt(u.bio?.trim() || u.title || ""),
  }));
}

export function founderExcerpt(value: string) {
  const text = value.trim().replace(/\s+/g, " ");
  const characters = Array.from(text);
  if (characters.length <= 140) return text;
  const preview = characters.slice(0, 140).join("");
  const end = characters[140] === " " ? preview : preview.replace(/\s+\S*$/, "");
  return (end || preview).replace(/[.…,;:!?\s]+$/, "") + "....";
}

export type SuggestedFounder = Awaited<ReturnType<typeof getSuggestedFounders>>[number];
