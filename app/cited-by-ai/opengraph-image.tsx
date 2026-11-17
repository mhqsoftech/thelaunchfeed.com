import { staticOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/card";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "Launches cited by Google's AI Overviews";

export default staticOgImage({
  eyebrow: "Cited by AI",
  title: "Launched here. Cited by Google's AI.",
  subtitle: "Real Google searches where the AI Overview used a Launch Feed page as its source.",
});
