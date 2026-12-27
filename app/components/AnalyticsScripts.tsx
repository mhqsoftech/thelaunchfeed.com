"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { dashboards } from "@/lib/dashboard-urls";
import { getStoredConsent, TLF_CONSENT_CHANGED_EVENT, TLF_COOKIE_CONSENT_KEY } from "@/app/lib/cookieConsent";

const measurementId = "G-0SNJ5D2ZK4";
const clarityId = "y3x2emb0lf";
const deniedAds = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
type Tracker = (...args: unknown[]) => void;
type Browser = Window & {
  dataLayer?: IArguments[];
  gtag?: Tracker;
  clarity?: Tracker & { q?: IArguments[] };
  "ga-disable-G-0SNJ5D2ZK4"?: boolean;
};

function load(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

// Both vendor bootstrap snippets queue an Arguments object for each call.
function trackerQueue(queue: IArguments[]): Tracker {
  // eslint-disable-next-line prefer-rest-params -- preserve the vendor command format
  return function () { queue.push(arguments); };
}

let previousChoice: boolean | undefined;
let configured = false;
let lastPage = "";
let clarityStarted = false;

function syncAnalytics() {
  // Prepared on hover but not opened yet: not a visit until it is.
  if ((document as Document & { prerendering?: boolean }).prerendering) {
    document.addEventListener("prerenderingchange", syncAnalytics, { once: true });
    return;
  }
  const browser = window as Browser;
  const choice = getStoredConsent()?.analytics;
  const changed = previousChoice !== choice;
  previousChoice = choice;
  browser["ga-disable-G-0SNJ5D2ZK4"] = choice === false;
  if (choice === false) {
    if (!changed) return;
    browser.gtag?.("consent", "update", { ...deniedAds, analytics_storage: "denied" });
    browser.clarity?.("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
    lastPage = "";
    return;
  }

  // A choice made before the dashboards had their own domain may not have
  // reached this one yet, so nothing loads there until one is known.
  const host = dashboards.hostOf(location.host);
  if (choice === undefined && (host === "admin" || host === "user")) return;

  const queue = browser.dataLayer ??= [];
  const gtag: Tracker = browser.gtag ??= trackerQueue(queue);
  if (!configured) {
    configured = true;
    if (choice === undefined) {
      gtag("consent", "default", {
        ...deniedAds, analytics_storage: "denied",
        region: "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH".split(" "),
      });
    }
    gtag("consent", "default", { ...deniedAds, analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", measurementId, { send_page_view: false });
    load("https://www.googletagmanager.com/gtag/js?id=" + measurementId);
  } else if (choice && changed) {
    gtag("consent", "update", { ...deniedAds, analytics_storage: "granted" });
  }

  // Exclude checkout identifiers, sign-in tokens and search text from page URLs.
  const page = location.origin + location.pathname;
  if (page !== lastPage) {
    gtag("event", "page_view", { page_location: page, page_title: document.title,
      ...(lastPage ? { page_referrer: lastPage } : {}) });
    lastPage = page;
  }
  if (choice && !clarityStarted) {
    clarityStarted = true;
    const pending: IArguments[] = [];
    browser.clarity ??= Object.assign(trackerQueue(pending), { q: pending });
    browser.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
    load("https://www.clarity.ms/tag/" + clarityId);
  } else if (choice && changed) {
    browser.clarity?.("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
  }
}

export default function AnalyticsScripts() {
  const path = usePathname();
  useEffect(() => {
    syncAnalytics();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === TLF_COOKIE_CONSENT_KEY) syncAnalytics();
    };
    window.addEventListener(TLF_CONSENT_CHANGED_EVENT, syncAnalytics);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(TLF_CONSENT_CHANGED_EVENT, syncAnalytics);
      window.removeEventListener("storage", onStorage);
    };
  }, [path]);
  return null;
}
