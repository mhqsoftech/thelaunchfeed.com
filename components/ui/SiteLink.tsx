"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { dashboards, siteUrl } from "@/lib/dashboard-urls";
import { useDashboard } from "@/lib/use-route-path";

/**
 * next/link for components that also appear on a dashboard. Going between the
 * site and a dashboard changes domain, which needs an ordinary page load.
 */
export default function SiteLink(props: ComponentProps<typeof Link>) {
  const dashboard = useDashboard();
  const { href } = props;
  const crosses =
    dashboards.enabled &&
    typeof href === "string" &&
    href.startsWith("/") &&
    (dashboard !== null || /^\/(admin|profile)([/?#]|$)/.test(href));
  if (!crosses) return <Link {...props} />;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- next/link options an <a> doesn't take
  const { prefetch, replace, scroll, shallow, passHref, legacyBehavior, onNavigate, as, locale, ...anchor } = props;
  return <a {...anchor} href={siteUrl(href)} />;
}
