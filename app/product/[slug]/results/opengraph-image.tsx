import { getLaunchResults } from "@/lib/queries/launch-results";
import { ogCard, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/card";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "Launch results on The Launch Feed";

export default async function ResultsOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await getLaunchResults(decodeURIComponent((await params).slug).trim()).catch(() => null);
  if (!r) return ogCard({ eyebrow: "Launch results", title: "The Launch Feed", image: "/logo.png" });
  return ogCard({
    eyebrow: "Launch results",
    title: r.headline,
    subtitle: r.product.name,
    image: r.product.logoUrl,
    fallbackInitials: r.product.name.slice(0, 2),
    stats: [
      { label: r.votes === 1 ? "upvote" : "upvotes", value: r.votes },
      ...(r.visitors !== null ? [{ label: "visitors", value: r.visitors }] : []),
    ],
  });
}
