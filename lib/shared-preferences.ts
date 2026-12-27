import { dashboards } from "./dashboard-urls";

/**
 * Browser choices (theme, cookie consent) that hold on the site and on both
 * dashboard subdomains. localStorage stops at one subdomain, so each choice is
 * also kept in a cookie for the whole domain, which wins when they differ.
 */
export const SHARED_KEYS = ["tlf-theme", "tlf_cookie_consent"] as const;
type SharedKey = (typeof SHARED_KEYS)[number];

function readCookie(key: SharedKey): string | null {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${key}=`))?.slice(key.length + 1);
  try {
    return raw ? decodeURIComponent(raw) : null;
  } catch {
    return null;
  }
}

function writeCookie(key: SharedKey, value: string, maxAge = 60 * 60 * 24 * 365) {
  const { cookieDomain } = dashboards;
  if (!cookieDomain) return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${key}=${encodeURIComponent(value)}; Path=/; Domain=${cookieDomain}; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export const readPreference = (key: SharedKey): string | null => readCookie(key) ?? localStorage.getItem(key);

export function writePreference(key: SharedKey, value: string) {
  writeCookie(key, value);
  localStorage.setItem(key, value);
}

export function removePreference(key: SharedKey) {
  writeCookie(key, "", 0);
  localStorage.removeItem(key);
}

/** Copies choices made before the subdomains existed into the shared cookies. */
export function sharePreferences() {
  for (const key of SHARED_KEYS) {
    try {
      const value = localStorage.getItem(key);
      if (value && readCookie(key) === null) writeCookie(key, value);
    } catch {
      // Storage is blocked: there is nothing to share.
    }
  }
}
