"use client";

import { useReportWebVitals } from "next/web-vitals";
import { trackAnalyticsEvent } from "@/app/lib/analytics";

type WebVitalsCallback = Parameters<typeof useReportWebVitals>[0];

const reportWebVital: WebVitalsCallback = (metric) => {
  let pagePath = window.location.pathname;
  try {
    pagePath = new URL(metric.navigationURL || window.location.href, window.location.origin).pathname;
  } catch {}

  trackAnalyticsEvent("web_vitals", {
    metric_name: metric.name,
    value: Math.round(metric.name === "CLS" ? metric.value * 1000 : metric.value),
    metric_id: metric.id,
    metric_rating: metric.rating || "unknown",
    page_path: pagePath,
    navigation_type: metric.navigationType || "unknown",
  });
};

export default function WebVitals() {
  useReportWebVitals(reportWebVital);
  return null;
}
