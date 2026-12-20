import { z } from "zod";

export const webUrl = z.string().trim().max(2048).url().refine(value => {
  const url = URL.parse(value);
  return url && /^https?:$/.test(url.protocol) && !url.username && !url.password;
});

export const orderInput = z.object({
  quantity: z.union([z.literal(50), z.literal(110)]),
  submissionId: z.string().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(140),
  websiteUrl: webUrl,
  brief: z.string().trim().min(10).max(5000),
  assetUrl: webUrl.optional(),
  authorized: z.literal(true),
});
