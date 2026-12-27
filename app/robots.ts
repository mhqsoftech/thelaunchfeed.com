import type { MetadataRoute } from "next";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://thelaunchfeed.com").replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Keep ChatGPT search discovery explicit. Search crawling is independent
      // from OpenAI's GPTBot training crawler; public pages stay crawlable while
      // account, admin, API, and redirect routes remain blocked.
      {
        userAgent: "OAI-SearchBot",
        allow: "/",
        disallow: ["/admin", "/api/", "/handler/", "/login", "/profile", "/go/", "/r/"],
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/handler/", "/login", "/profile", "/go/", "/r/"],
      },
    ],
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
