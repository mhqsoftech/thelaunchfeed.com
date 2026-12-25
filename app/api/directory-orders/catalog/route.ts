import { z } from "zod";
import { isAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { directoryAccess } from "@/lib/directory-orders/access";
import { getCatalog, reviewPrefix } from "@/lib/directory-orders/catalog";
import { domainName, matchingSite, reviewInput } from "@/lib/directory-orders/review";

// Research leads are deliberately separate from getCatalog() and cannot be assigned.
export async function GET() {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  const { default: leads } = await import("@/lib/directory-orders/prospects.json");
  return Response.json(leads, { headers: { "Cache-Control": "private, no-store" } });
}

const requestSchema = z.union([z.object({ suspend: domainName }).strict(), reviewInput]);

export async function POST(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  const error = (error: string) => Response.json({ error }, { status: 400 });
  if (!parsed.success) return error("Use public HTTPS links on the directory domain without query parameters. Check all review criteria.");
  const data = parsed.data;
  const domain = "suspend" in data ? data.suspend : data.domain;
  const sites = await getCatalog();
  const previous = matchingSite(sites, domain);
  if (previous?.status === "exclude" || domain === "producthunt.com" || domain.endsWith(".producthunt.com")) {
    return error("This destination is excluded from client submissions.");
  }
  if ((previous && previous.domain !== domain) || sites.some(s => s.domain.endsWith("." + domain))) {
    return error("Use the existing catalog domain.");
  }
  if ("suspend" in data && !previous) return error("Unknown directory.");
  const checked = new Date().toISOString().slice(0, 10);
  const site = "suspend" in data
    ? { ...previous!, checked, status: "review", reason: "Removed from active use by an admin. Recheck before submitting." }
    : { domain, name: data.name, url: data.url, source: data.source, tags: data.tags, reason: data.reason, checked, status: "verified" };
  const key = reviewPrefix + domain;
  const value = { site, reviewer: user.id };
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  return Response.json(site);
}
