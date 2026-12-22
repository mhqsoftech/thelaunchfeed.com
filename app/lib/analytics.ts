"use client";

import { getStoredConsent } from "./cookieConsent";

type AnalyticsParams = Record<string, string | number | boolean>;
type Gtag = (command: "event", eventName: string, params: AnalyticsParams) => void;

/** Send product engagement and performance events using the Google tag’s consent settings. */
export function trackAnalyticsEvent(eventName: string, params: AnalyticsParams) {
  if (typeof window === "undefined" || getStoredConsent()?.analytics === false) return;
  const gtag = (window as Window & { gtag?: Gtag }).gtag;
  if (typeof gtag === "function") gtag("event", eventName, params);
}
