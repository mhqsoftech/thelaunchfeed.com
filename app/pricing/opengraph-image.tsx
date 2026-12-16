import { staticOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/card";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "The Launch Feed pricing";

export default staticOgImage({
  eyebrow: "Pricing",
  title: "Launch free, or get seen for 30 days",
  subtitle: "Free launches, $5 Featured, $10 Premium Spotlight, $1 sidebar Spotlight. No subscriptions.",
});
