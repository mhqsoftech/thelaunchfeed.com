import { prisma } from "@/lib/db";
import base from "./catalog.json";
import { currentReview, type Site } from "./review";

export const reviewPrefix = "directory.review.";
export async function getCatalog() {
  const rows = await prisma.appSetting.findMany({ where: { key: { startsWith: reviewPrefix } } });
  const index = new Map(base.map(site => [site.domain, site]));
  for (const row of rows) {
    const { site } = row.value as unknown as { site: Site };
    if (index.get(site.domain)?.status !== "exclude") index.set(site.domain, site);
  }
  const now = Date.now();
  return Array.from(index.values(), s => currentReview(s, now));
}
