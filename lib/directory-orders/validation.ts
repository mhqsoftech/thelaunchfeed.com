import { z } from "zod";
import { cmsPlatforms } from "./shared";

export const cmsEmail = z.string().trim().max(254).email();
export const cmsUpdate = z.object({ cmsInviteEmail: z.union([cmsEmail, z.literal(""), z.null()]) }).strict();

export const webUrl = z.string().trim().max(2048).url().refine(value => {
  const url = URL.parse(value);
  return url && /^https?:$/.test(url.protocol) && !url.username && !url.password;
});

const text = (max: number) => z.string().trim().min(1).max(max);
export const listingInput = z.object({
  footerHelp: z.object({ platform: z.enum(cmsPlatforms), scope: z.literal("footer-only") }).strict().optional(),
  tagline: text(255), category: text(140), keywords: text(1000), audience: text(1000),
  features: text(3000), pricing: text(100), plans: text(2000), platforms: text(250),
  demoUrl: webUrl, pricingUrl: webUrl, maker: text(140), companyLocation: text(140),
  contact: z.string().trim().max(254).email(), socialUrl: webUrl, githubUrl: webUrl,
  exclusions: text(2000), notes: text(2000),
  logoUrl: webUrl, screenshots: z.array(webUrl).max(5),
}).partial();
export type Listing = z.infer<typeof listingInput>;

export const orderInput = z.object({
  quantity: z.union([z.literal(50), z.literal(110)]),
  submissionId: text(128).optional(),
  name: text(140),
  websiteUrl: webUrl,
  brief: z.string().trim().min(10).max(5000),
  assetUrl: webUrl.optional(),
  listing: listingInput.optional(),
  authorized: z.literal(true),
});

export const mailInput = z.object({
  subject: text(160).refine(s => !/[\r\n]/.test(s)),
  body: text(4000),
}).refine(t => !/\{\{|\}\}/.test((t.subject + t.body).replace(/\{\{(name|product|quantity)\}\}/g, "")));
