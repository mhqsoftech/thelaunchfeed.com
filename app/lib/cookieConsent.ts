"use client";

import { readPreference, removePreference, writePreference } from "@/lib/shared-preferences";

export const TLF_COOKIE_CONSENT_KEY = "tlf_cookie_consent";
export const TLF_OPEN_SETTINGS_EVENT = "tlf-open-cookie-settings";
export const TLF_CONSENT_CHANGED_EVENT = "tlf-consent-changed";

export type CookieConsentSettings = {
  essential: true;
  analytics: boolean;
  decidedAt: string;
  version: string;
};

// Browsers can block localStorage. Keep the current tab's choice in that case.
let tabChoice: CookieConsentSettings | null = null;

/**
 * Reads user cookie consent from localStorage.
 * Returns null if the user hasn't made a choice yet.
 */
export function getStoredConsent(): CookieConsentSettings | null {
  if (typeof window === "undefined") return null;
  if (tabChoice) return tabChoice;
  try {
    const raw = readPreference(TLF_COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.analytics === "boolean") {
      return parsed as CookieConsentSettings;
    }
  } catch {
    // If invalid JSON, treat as no consent
  }
  return null;
}

/**
 * Saves user cookie consent choices to localStorage and applies them to trackers immediately.
 */
export function saveConsent(analyticsGranted: boolean): CookieConsentSettings {
  const settings: CookieConsentSettings = {
    essential: true,
    analytics: analyticsGranted,
    decidedAt: new Date().toISOString(),
    version: "1.0",
  };

  if (typeof window !== "undefined") {
    try {
      writePreference(TLF_COOKIE_CONSENT_KEY, JSON.stringify(settings));
      tabChoice = null;
    } catch {
      tabChoice = settings;
    }
    window.dispatchEvent(new CustomEvent(TLF_CONSENT_CHANGED_EVENT));
  }

  return settings;
}

/**
 * Clears stored cookie consent from localStorage (useful for re-testing or explicit reset).
 */
export function resetConsent() {
  if (typeof window !== "undefined") {
    tabChoice = null;
    try {
      removePreference(TLF_COOKIE_CONSENT_KEY);
    } catch {}
  }
}

/**
 * Triggers the cookie consent modal/banner to reopen so the user can review or change their preferences.
 */
export function openCookieSettings() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TLF_OPEN_SETTINGS_EVENT));
  }
}
