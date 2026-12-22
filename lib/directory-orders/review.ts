import { z } from "zod";
import { webUrl } from "./validation";
import type { Order } from "./queries";
import { directoryFields, listingLabels } from "./shared";

export type Site = (typeof import("./catalog.json"))[number];
export const domainName = z.string().trim().toLowerCase()
  .max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/).transform(s => s.replace(/^www\./, ""));
const publicLink = webUrl.refine(s => s.startsWith("https://") && !URL.parse(s)?.search);
export const reviewInput = z.object({
  domain: domainName,
  name: z.string().trim().min(2).max(100),
  url: publicLink, source: publicLink,
  tags: z.string().trim().min(2).max(120),
  reason: z.string().trim().min(15).max(500),
  free: z.literal(true), representative: z.literal(true), quality: z.literal(true),
}).refine(row => [row.url, row.source].every(link =>
  URL.parse(link)?.hostname.replace(/^www\./, "") === row.domain));
export function ready(site: Site) {
  return site.status === "documented" || site.status === "verified";
}

export function currentReview(site: Site, now: number) {
  if (!ready(site) || Date.parse(site.checked) + 60 * 86400000 > now) return site;
  return { ...site, status: "review", reason: "Recheck after 60 days. " + site.reason };
}

export function matchingSite(sites: Site[], domain: string) {
  return sites.find(s => domain === s.domain || domain.endsWith("." + s.domain));
}

export function eligibleSites(sites: Site[], order: Pick<Order, "listing" | "websiteUrl"> & { tasks: Pick<Order["tasks"][number], "id" | "domain">[] }, taskId: string) {
  const exclusions = order.listing?.exclusions?.toLowerCase() ?? "";
  const own = URL.parse(order.websiteUrl)?.hostname.replace(/^www\./, "") ?? "";
  const other = order.tasks.filter(t => t.id !== taskId && t.domain).map(t => t.domain!);
  const terms = [order.listing?.category, order.listing?.keywords, order.listing?.audience].join(" ").toLowerCase().split(/\W+/);
  const score = (site: Site) => site.tags.toLowerCase().split(/\W+/).filter(t => t && terms.includes(t)).length;
  return sites.filter(s => ready(s) && !exclusions.includes(s.domain) && !exclusions.includes(s.name.toLowerCase())
    && ![own, ...other].some(d => d === s.domain || d.endsWith("." + s.domain) || s.domain.endsWith("." + d)))
    .sort((a,b) => score(b) - score(a) || a.name.localeCompare(b.name));
}

// A positive list keeps account email, customer exclusions and internal notes out of the clipboard.
export function listingCopy(order: Pick<Order, "name" | "brief" | "websiteUrl" | "assetUrl" | "listing">) {
  const { name, brief, websiteUrl, assetUrl, listing } = order;
  const fields = [["Product", name], ["Website", websiteUrl], ["Tagline", listing?.tagline], ["Description", brief]];
  for (const key of directoryFields) {
    if (key === "name" || key === "brief" || key === "tagline" || key === "assetUrl") continue;
    fields.push([listingLabels[key], listing?.[key]]);
  }
  fields.push(["Media kit", assetUrl ?? ""]);
  return fields.filter((pair): pair is [string,string] => !!pair[1]);
}
