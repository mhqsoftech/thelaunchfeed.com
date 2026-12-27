import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { dashboards } from "@/lib/dashboard-urls";
import { sharedSessionCookies } from "@/lib/session-cookies";

/**
 * Content negotiation for AI agents — auto-applies to every current AND
 * future public page.
 *
 * Requests are converted to Markdown when either:
 *   - `Accept: text/markdown` is ranked at or above `text/html`, or
 *   - the `?format=md` query parameter is set.
 *
 * The matcher below opts EVERY route in by default and excludes only the
 * paths that must never be markdown-converted: Next.js internals, static
 * assets, APIs (including the /api/md renderer itself — that would loop),
 * admin/moderator dashboards, auth flows, sitemaps, and machine-readable
 * files. Any new content route you add later is covered automatically.
 */

// Route prefixes that must always fall through untouched.
const EXCLUDE_PREFIXES = [
  "/api/",
  "/admin",
  "/handler",
  "/_next/",
  "/.well-known/",
  "/static/",
  "/fonts/",
  "/CL0/",
];

// Exact paths that must always fall through untouched.
const EXCLUDE_EXACT = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/favicon.ico",
  "/manifest.json",
  "/manifest.webmanifest",
]);

// File extensions we never rewrite — belt for anything that slips past the
// matcher (image URLs served from app routes, downloads, etc.).
const ASSET_EXT = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|woff2?|ttf|otf|pdf|zip|xml|txt|json|mp4|webm|mp3|wav)$/i;

// Next.js metadata file conventions — these routes render binary images
// (PNG/ICO) even though the URL has no file extension. Converting them
// to markdown would feed image bytes to Turndown and return garbage.
const METADATA_ROUTE = /\/(?:opengraph-image|twitter-image|icon|apple-icon|apple-touch-icon)(?:-\w+)?(?:\/|$)/;

function wantsMarkdown(req: NextRequest): boolean {
  if (req.nextUrl.searchParams.get("format") === "md") return true;

  const accept = req.headers.get("accept") || "";
  if (!accept.includes("text/markdown")) return false;

  // Only serve markdown when the caller ranks it at or above HTML. Browsers
  // send `text/html,application/xhtml+xml,...` and never include
  // `text/markdown`, so humans stay on the React app; agents that send
  // `Accept: text/markdown, text/html;q=0.9` get the markdown view.
  const htmlIdx = accept.indexOf("text/html");
  const mdIdx = accept.indexOf("text/markdown");
  return mdIdx !== -1 && (htmlIdx === -1 || mdIdx < htmlIdx);
}

function isEligiblePath(pathname: string): boolean {
  if (EXCLUDE_EXACT.has(pathname)) return false;
  if (EXCLUDE_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p))) {
    return false;
  }
  if (ASSET_EXT.test(pathname)) return false;
  if (METADATA_ROUTE.test(pathname)) return false;
  return true;
}

/**
 * admin.<site>/ shows /admin and user.<site>/@name shows /profile. The old
 * addresses lead there, and every other page stays on the main site.
 */
function routeDashboard(req: NextRequest): NextResponse | null {
  const host = dashboards.hostOf(req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  if (!host) return null;
  const { search } = req.nextUrl;
  const pathname = req.nextUrl.pathname.replace(/(.)\/$/, "$1");

  if (host === "site") {
    const target = pathname === "/admin" ? dashboards.admin : pathname === "/profile" ? dashboards.user : null;
    if (!target) return null;
    const res = NextResponse.redirect(`${target}/${search}`, 307);
    res.headers.set("Cache-Control", "private, no-store");
    for (const cookie of sharedSessionCookies(req.headers.get("cookie"), dashboards.cookieDomain!)) {
      res.headers.append("Set-Cookie", cookie);
    }
    return res;
  }

  // The name is only for show: /profile always loads the signed-in person's own data.
  if (pathname === "/" || (host === "user" && /^\/@[^/]+$/.test(pathname))) {
    const page = req.nextUrl.clone();
    page.pathname = host === "admin" ? "/admin" : "/profile";
    const res = NextResponse.rewrite(page);
    res.headers.set("X-Robots-Tag", "noindex");
    // Lets the main site prepare this page on hover (dashboards.speculationRules).
    if (host === "user") res.headers.set("Supports-Loading-Mode", "credentialed-prerender");
    return res;
  }
  return NextResponse.redirect(`${dashboards.site}${req.nextUrl.pathname}${search}`, 307);
}

export function proxy(req: NextRequest) {
  const dashboard = routeDashboard(req);
  if (dashboard) return dashboard;

  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();
  if (!wantsMarkdown(req)) {
    const { pathname, searchParams } = req.nextUrl;
    // The home page is cached, so its week and legacy tab links have their own route.
    if (pathname === "/" && (searchParams.has("week") || searchParams.has("tab"))) {
      const weeks = req.nextUrl.clone();
      weeks.pathname = "/weeks";
      return NextResponse.rewrite(weeks);
    }
    return NextResponse.next();
  }

  const pathname = req.nextUrl.pathname;
  if (!isEligiblePath(pathname)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = `/api/md${pathname.replace(/\/$/, "") || ""}`;
  const res = NextResponse.rewrite(url);
  // Vary on Accept so Cloudflare / Vercel edge caches keep the HTML and
  // Markdown representations in separate buckets — a browser must never
  // receive a cached markdown response, and vice versa.
  res.headers.set("Vary", "Accept");
  return res;
}

// Match every path except the ones we can prove should never be converted.
// Anything that survives this matcher is then filtered by isEligiblePath
// above, so the two layers combined guarantee no loop, no asset breakage,
// and no accidental markdown for admin or API responses.
export const config = {
  matcher: [
    "/((?!api|_next|CL0|\\.well-known|static|fonts|favicon.ico|robots.txt|sitemap.xml|manifest.json|manifest.webmanifest|llms.txt|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|woff2?|ttf|otf|pdf|zip|xml|txt|json|mp4|webm|mp3|wav)).*)",
  ],
};
