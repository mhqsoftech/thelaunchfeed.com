import type { Metadata } from "next";
import HomeBoard from "@/components/home/HomeBoard";

/** Served from Cloudflare's cache. Votes, launches and edits refresh it at once
 *  (lib/revalidate-boards.ts). It must not read searchParams, which would turn
 *  the cache off: proxy.ts sends `/?week=` and `/?tab=` to app/weeks. */
export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return <HomeBoard />;
}
