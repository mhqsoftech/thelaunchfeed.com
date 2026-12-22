import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { getPublicSlots, getSlotsCacheVersion } from "@/lib/queries/slots";
import { getFoundersCacheVersion, getTopFounders } from "@/lib/queries/founders";

import { getCategoriesWithCounts } from "@/lib/queries/categories";
import { getDirectoryEmbeds } from "@/app/actions/directoryEmbeds";
import { heartbeat } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const revalidate = 30;
// Headroom for the traffic heartbeat that runs after the response.
export const maxDuration = 60;

let layoutServerCache: {
  timestamp: number;
  slotsVersion: number;
  foundersVersion: number;
  data: any;
} | null = null;
const LAYOUT_CACHE_TTL_MS = 30_000; // 30 seconds

/**
 * Everything the MainLayoutShell needs to render — pulled once per
 * visit and refreshed on tab focus. Kept intentionally small so the
 * layout stays snappy.
 */
export async function GET() {
  // Every visit doubles as a scheduler heartbeat (throttled to ~1/min across
  // all instances), so launches publish on time even with no external pinger.
  after(() => heartbeat("traffic").catch((err) => console.error("[jobs] heartbeat failed:", err)));

  try {
    if (
      layoutServerCache &&
      layoutServerCache.slotsVersion === getSlotsCacheVersion() &&
      layoutServerCache.foundersVersion === getFoundersCacheVersion() &&
      Date.now() - layoutServerCache.timestamp < LAYOUT_CACHE_TTL_MS
    ) {
      return NextResponse.json(layoutServerCache.data, {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      });
    }

    const slotsVersionAtStart = getSlotsCacheVersion();
    const foundersVersion = getFoundersCacheVersion();
    const now = new Date();
    const weekStart = new Date(Date.now() - 7 * 86400 * 1000);
    const monthStart = new Date(Date.now() - 30 * 86400 * 1000);

    const [
      featured,
      rotating,
      rail,
      weeklyProducts,
      monthlyProducts,
      categories,
      topFounders,
      directoryEmbeds,
    ] = await Promise.all([
      getPublicSlots("FEATURED").catch(() => []),
      getPublicSlots("ROTATING").catch(() => []),
      getPublicSlots("RAIL").catch(() => []),
      // Only needed as a fallback for the eight rotating slots
      prisma.product
        .findMany({
          where: { status: "LIVE", launchedAt: { gte: weekStart, lte: now } },
          orderBy: [{ voteCount: "desc" }, { launchedAt: "desc" }],
          take: 8,
          select: {
            id: true,
            slug: true,
            name: true,
            tagline: true,
            logoUrl: true,
            websiteUrl: true,
          },
        })
        .catch(() => []),
      // A compact set for the category rails, capped at five per category.
      prisma.product
        .findMany({
          where: { status: "LIVE", launchedAt: { gte: monthStart, lte: now } },
          orderBy: [{ voteCount: "desc" }, { launchedAt: "desc" }],
          take: 50,
          select: {
            id: true,
            slug: true,
            name: true,
            tagline: true,
            voteCount: true,
            logoUrl: true,
            websiteUrl: true,
            category: { select: { name: true } },
          },
        })
        .catch(() => []),
      // All categories with live product counts for right rail
      getCategoriesWithCounts().catch(() => []),
      getTopFounders(50).catch(() => []),
      getDirectoryEmbeds(),
    ]);

    // Organic fallback cards also go to the maker's real website.
    const shapeSlot = (p: (typeof weeklyProducts)[number], prefix: string) => {
      const site = typeof p.websiteUrl === "string" ? p.websiteUrl.trim() : "";
      return {
        id: `${prefix}-${p.id}`,
        kind: "CUSTOM" as const,
        name: p.name,
        tagline: p.tagline,
        url: site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : `/product/${p.slug}`,
        external: Boolean(site),
        logoUrl: p.logoUrl ?? null,
        productSlug: p.slug ?? null,
      };
    };

    const finalFeatured =
      featured.length > 0
        ? featured
        : monthlyProducts.slice(0, 8).map((p) => shapeSlot(p, "feat"));

    const finalRotating =
      rotating.length > 0
        ? rotating
        : weeklyProducts.slice(0, 8).map((p) => shapeSlot(p, "rot"));

    const mappedCategories = categories.map((c: any) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      productCount: c.productCount ?? c._count?.products ?? 0,
    }));

    const responseData = {
      featured: finalFeatured,
      rotating: finalRotating,
      // Sidebar Spotlight: only real bookings, never filled with fallbacks.
      // The shell shows 4 at a time and rotates through the rest.
      rail,
      monthlyProducts: monthlyProducts.map(({id, slug, name, logoUrl, voteCount, category}) => ({
        id, slug, name, logoUrl, votes: voteCount, category: category?.name || "Tech",
      })),
      categories: mappedCategories,
      topFounders: topFounders.slice(0, 25).map(({ id, username, name, image, totalVotes, productsCount }) => ({
        id, username, name, image, totalVotes, productsCount,
      })),
      directoryEmbeds,
    };

    layoutServerCache = { timestamp: Date.now(), slotsVersion: slotsVersionAtStart, foundersVersion, data: responseData };

    return NextResponse.json(responseData, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (err) {
    console.error("Layout data GET error:", err);
    return NextResponse.json(
      {
        featured: [],
        rotating: [],
        rail: [],
        monthlyProducts: [],
        categories: [],
        topFounders: [],
        directoryEmbeds: [],
      },
      { status: 200 }
    );
  }
}
