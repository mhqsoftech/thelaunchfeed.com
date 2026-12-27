import type { Metadata } from "next";
import { redirect } from "next/navigation";
import HomeBoard from "@/components/home/HomeBoard";

/** `/?week=` and `/?tab=` addresses, sent here by proxy.ts. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/** Legacy `/?tab=` links for the longer boards go to their own pages.
 *  (Not TAB_PATHS: values exported from a client module aren't readable here.) */
const LEGACY_TABS: Record<string, string> = {
  monthly: "/leaderboard/monthly",
  yearly: "/leaderboard/yearly",
  alltime: "/leaderboard/all-time",
};

export default async function WeeksPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; week?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const legacy = params.tab && LEGACY_TABS[params.tab];
  if (legacy) redirect(legacy);
  return <HomeBoard weekParam={params.week} />;
}
