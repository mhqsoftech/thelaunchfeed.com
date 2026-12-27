/**
 * The admin and user dashboards have their own addresses:
 * https://admin.thelaunchfeed.com/#overview and https://user.thelaunchfeed.com/@name.
 * proxy.ts serves /admin and /profile there. Any other site address (localhost,
 * a preview) has no such subdomains and keeps the plain /admin and /profile.
 * To try them locally, run the site as http://tlf.localhost:<port>.
 */
export function dashboardUrls(appUrl: string) {
  const site = new URL(appUrl);
  const enabled = site.hostname === "thelaunchfeed.com" || site.hostname.endsWith(".localhost");
  const subdomain = (name: string) => `${site.protocol}//${name}.${site.host}`;
  const admin = subdomain("admin");
  const user = subdomain("user");

  return {
    enabled,
    site: site.origin,
    admin,
    user,
    /** Cookies set for this domain reach the site and both dashboards. */
    cookieDomain: enabled ? site.hostname : undefined,
    hostOf(host: string | null): "site" | "admin" | "user" | null {
      if (!enabled || !host) return null;
      if (host === site.host) return "site";
      if (host === `admin.${site.host}`) return "admin";
      return host === `user.${site.host}` ? "user" : null;
    },
    /**
     * Speculation rules: hovering or pressing a dashboard link loads it early,
     * so the click shows it at once. Browsers without support ignore them. The
     * user dashboard is fully prepared; admin only downloads its page, because
     * the Directory Assistant extension registers with every admin tab it sees.
     */
    speculationRules: enabled
      ? JSON.stringify({
          prerender: [{ where: { href_matches: `${site.origin}/profile*` }, eagerness: "moderate" }],
          prefetch: [{ where: { href_matches: `${site.origin}/admin*` }, eagerness: "moderate" }],
        })
      : null,
    /** A page of the main site, as a link that also works from a dashboard. */
    siteUrl: (path: string) => (enabled && path.startsWith("/") ? site.origin + path : path),
  };
}

export const dashboards = dashboardUrls(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
export const siteUrl = dashboards.siteUrl;

/** The full address of a main-site page, for links people copy. Browser only. */
export const shareUrl = (path: string) => new URL(siteUrl(path), window.location.origin).href;
