import { BrowseFrame } from "./MainLayoutShell";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { doto, geistSans, geistMono } from "./fonts";
import SessionBridge from "./components/SessionBridge";
import CookieConsentBanner from "./components/CookieConsentBanner";
import AnalyticsScripts from "./components/AnalyticsScripts";
import WebVitals from "./components/WebVitals";
import { RoutePathProvider } from "@/lib/use-route-path";
import { dashboards } from "@/lib/dashboard-urls";
import { scriptRecoveryScript } from "@/lib/script-recovery";
import { organizationNode, websiteNode } from "@/lib/seo/schema";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://thelaunchfeed.com"),
  // No site-wide canonical: a canonical here is inherited by every page that
  // forgets its own, silently pointing them all at the homepage.
  title: "The Launch Feed: Launch Your Product Free, Every Day",
  description:
    "Launch your SaaS, AI tool or startup free. New products go live daily at 6:00 AM IST, makers upvote, the top 3 win badges, and every launch gets a permanent page.",
  keywords: [
    "launch your product",
    "free product launch",
    "product hunt alternative",
    "where to launch a startup",
    "launch saas",
    "submit ai tool",
    "startup directory",
    "weekly product leaderboard",
    "verified mrr",
    "indie hacker launch",
  ],
  authors: [{ name: "The Launch Feed" }],
  creator: "The Launch Feed",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://thelaunchfeed.com",
    siteName: "The Launch Feed",
    title: "The Launch Feed: Launch Your Product Free, Every Day",
    description:
      "A free daily launch board for SaaS, AI tools and startups. Launch at 6:00 AM IST, get upvotes, win badges and keep a permanent product page.",
  },
  twitter: {
    card: "summary_large_image",
    title: "The Launch Feed: Launch Your Product Free, Every Day",
    description:
      "A free daily launch board for SaaS, AI tools and startups. Launch at 6:00 AM IST, get upvotes and win badges.",
    creator: "@thelaunchfeed",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
  // Google Search Console is verified by the HTML file
  // public/googled2d6cb4f814366f3.html (a meta tag needs a different token).
  verification: {
    other: {
      "msvalidate.01": "CEA1513666614736E084DBC2073583AE",
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAF8" },
    { media: "(prefers-color-scheme: dark)", color: "#09090B" },
  ],
};

/**
 * Theme-init script — runs synchronously before paint so the correct data-theme
 * attribute is on <html> before any paint. Reads the shared "tlf-theme" cookie, then localStorage,
 * then falls back to the OS `prefers-color-scheme` value.
 */
const themeInitScript = `(function(){try{var c=document.cookie.match(/(?:^|; )tlf-theme=([a-z]+)/),t=c?c[1]:localStorage.getItem("tlf-theme");if(t!=="void"&&t!=="thermal"&&t!=="light"){t=matchMedia("(prefers-color-scheme: dark)").matches?"void":"light";}document.documentElement.setAttribute("data-theme",t);var bg=t==="void"?"#09090B":t==="thermal"?"#050B14":"#FAFAF8";var fg=t==="light"?"#111111":"#F4F4F5";var s=document.createElement("style");s.setAttribute("data-theme-preload","");s.textContent="html,body{background:"+bg+";color:"+fg+";}";document.head.appendChild(s);}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${doto.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptRecoveryScript }} />
        <Script
          id="tlf-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-void text-ink font-sans">
        <a
          href="#main"
          data-page-shell=""
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-3 focus:py-2 focus:bg-signal focus:text-void focus:font-bold focus:rounded-sm"
        >
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [organizationNode(), websiteNode()],
            }),
          }}
        />
        {dashboards.speculationRules && (
          <script type="speculationrules" dangerouslySetInnerHTML={{ __html: dashboards.speculationRules }} />
        )}
        <SessionBridge />
        <AnalyticsScripts />
        <WebVitals />
        <RoutePathProvider>
          <CookieConsentBanner />
          {/* Page shells (MainLayoutShell) render the <header>/<main id="main">/<footer> landmarks. */}
          <div className="flex-1 flex flex-col"><BrowseFrame>{children}</BrowseFrame></div>
        </RoutePathProvider>
      </body>
    </html>
  );
}

