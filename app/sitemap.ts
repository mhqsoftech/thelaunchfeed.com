import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";

/**
 * Dynamic sitemap. Regenerates dynamically based on actual database timestamps
 * so that new products, founders, and category updates reflect the exact moment
 * they go live.
 *
 * Sections:
 *   - Static core routes (home, founders leaderboard, submit) with dynamic live timestamps
 *   - One entry per LIVE Product with exact updatedAt / launchedAt timestamp
 *   - One entry per public Founder profile with exact updatedAt timestamp
 *   - One entry per Category with exact latest product launch/update timestamp
 */

export const revalidate = 60; // 1 minute revalidation for real-time freshness

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, users, categories] = await Promise.all([
    prisma.product.findMany({
      where: { status: "LIVE", launchedAt: { lte: new Date() } },
      select: {
        slug: true,
        updatedAt: true,
        launchedAt: true,
        createdAt: true,
        voteCount: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    }),
    prisma.user.findMany({
      where: { isProfilePublic: true, products: { some: { status: "LIVE", launchedAt: { lte: new Date() } } } },
      select: {
        username: true,
        updatedAt: true,
        createdAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    }),
    prisma.category.findMany({
      select: {
        slug: true,
        createdAt: true,
        products: {
          where: { status: "LIVE", launchedAt: { lte: new Date() } },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { updatedAt: true, launchedAt: true },
        },
      },
    }),
  ]);

  // Exact live timestamps for root and leaderboard pages
  const latestProductTimestamp = products[0]?.updatedAt || products[0]?.launchedAt || products[0]?.createdAt;
  const latestFounderTimestamp = users[0]?.updatedAt || users[0]?.createdAt;

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${APP_URL}/`,
      ...(latestProductTimestamp ? { lastModified: new Date(latestProductTimestamp) } : {}),
      changeFrequency: "hourly",
      priority: 1.0,
    },
    ...(["weekly", "monthly", "yearly", "all-time"] as const).map((period) => ({
      url: `${APP_URL}/leaderboard/${period}`,
      ...(latestProductTimestamp ? { lastModified: new Date(latestProductTimestamp) } : {}),
      changeFrequency: (period === "weekly" ? "daily" : period === "monthly" ? "daily" : "weekly") as "daily" | "weekly",
      priority: period === "weekly" ? 0.9 : 0.8,
    })),
    {
      url: `${APP_URL}/categories`,
      ...(latestProductTimestamp ? { lastModified: new Date(latestProductTimestamp) } : {}),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/founders`,
      ...(latestFounderTimestamp ? { lastModified: new Date(latestFounderTimestamp) } : {}),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/submit`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${APP_URL}/launch-guide`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/product-hunt-alternative`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/pricing`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/cited-by-ai`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${APP_URL}/newsletter`,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${APP_URL}/badges`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${APP_URL}/about`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${APP_URL}/contact`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${APP_URL}/privacy`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${APP_URL}/terms`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  // Exact timestamp when product was launched or updated
  const productRoutes: MetadataRoute.Sitemap = products.map((p) => {
    const lastMod = p.updatedAt || p.launchedAt || p.createdAt;
    return {
      url: `${APP_URL}/product/${encodeURIComponent(p.slug)}`,
      ...(lastMod ? { lastModified: new Date(lastMod) } : {}),
      changeFrequency: "daily" as const,
      priority: Math.min(0.95, Math.max(0.5, 0.5 + (p.voteCount || 0) / 500)),
    };
  });

  // Exact timestamp when founder profile was created or updated
  const founderRoutes: MetadataRoute.Sitemap = users
    .filter((u) => u.username && u.username.trim().length > 0)
    .map((u) => {
      const lastMod = u.updatedAt || u.createdAt;
      return {
        url: `${APP_URL}/founder/${encodeURIComponent(u.username.replace(/^@/, "").trim())}`,
        ...(lastMod ? { lastModified: new Date(lastMod) } : {}),
        changeFrequency: "weekly" as const,
        priority: 0.6,
      };
    });

  // Exact timestamp of the latest product launched or updated inside this category
  // Empty categories are noindex (thin pages), so leave them out too.
  const categoryRoutes: MetadataRoute.Sitemap = categories.filter((c) => c.products.length > 0).map((c) => {
    const latestProductInCategory = c.products[0];
    const lastMod = latestProductInCategory?.updatedAt || latestProductInCategory?.launchedAt;
    return {
      url: `${APP_URL}/category/${encodeURIComponent(c.slug)}`,
      ...(lastMod ? { lastModified: new Date(lastMod) } : {}),
      changeFrequency: "daily" as const,
      priority: 0.7,
    };
  });

  return [...staticRoutes, ...productRoutes, ...founderRoutes, ...categoryRoutes];
}
