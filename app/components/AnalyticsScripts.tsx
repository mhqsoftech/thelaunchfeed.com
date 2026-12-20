"use client";

import { useEffect, useState } from "react";
import {
  applyConsentToTrackers,
  getStoredConsent,
  TLF_CONSENT_CHANGED_EVENT,
} from "@/app/lib/cookieConsent";

const GA_MEASUREMENT_ID = "G-0SNJ5D2ZK4";
const CLARITY_PROJECT_ID = "y3x2emb0lf";

type TrackerWindow = Window & {
  dataLayer?: unknown[][];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
};

function startAnalyticsTrackers() {
  const browser = window as TrackerWindow;

  browser.dataLayer ??= [];
  const gtag = browser.gtag ?? ((...args: unknown[]) => browser.dataLayer!.push(args));
  browser.gtag = gtag;

  if (!document.querySelector("script[data-tlf-gtag]")) {
    gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    gtag("js", new Date());
    gtag("config", GA_MEASUREMENT_ID);

    const script = document.createElement("script");
    script.async = true;
    script.dataset.tlfGtag = "true";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script);
  } else {
    gtag("consent", "update", { analytics_storage: "granted" });
  }

  if (!browser.clarity) {
    const clarityQueue: unknown[][] = [];
    const clarity = ((...args: unknown[]) => clarityQueue.push(args)) as NonNullable<TrackerWindow["clarity"]>;
    clarity.q = clarityQueue;
    browser.clarity = clarity;
  }
  browser.clarity?.("consentv2", {
    ad_Storage: "denied",
    analytics_Storage: "granted",
  });

  if (!document.querySelector("script[data-tlf-clarity]")) {
    const script = document.createElement("script");
    script.async = true;
    script.dataset.tlfClarity = "true";
    script.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
    document.head.appendChild(script);
  }
}

/** Load measurement scripts only after a visitor has opted into analytics. */
export default function AnalyticsScripts() {
  const [analyticsGranted, setAnalyticsGranted] = useState(false);

  useEffect(() => {
    const syncConsent = () => setAnalyticsGranted(Boolean(getStoredConsent()?.analytics));
    syncConsent();
    window.addEventListener(TLF_CONSENT_CHANGED_EVENT, syncConsent);
    return () => window.removeEventListener(TLF_CONSENT_CHANGED_EVENT, syncConsent);
  }, []);

  useEffect(() => {
    if (analyticsGranted) {
      startAnalyticsTrackers();
      return;
    }

    applyConsentToTrackers({
      essential: true,
      analytics: false,
      decidedAt: new Date().toISOString(),
      version: "1.0",
    });
  }, [analyticsGranted]);

  return null;
}
