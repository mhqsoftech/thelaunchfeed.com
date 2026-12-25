const base = "http://internal.invalid";

/**
 * Where to send someone after sign-in. The value comes from the address bar,
 * so only a path on this site is allowed. Browsers read "//host", "/\host" and
 * "/<tab>/host" as other sites, so let the URL parser decide.
 */
export function safeReturnPath(value: unknown, fallback = "/profile"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  let url: URL;
  try { url = new URL(value, base); } catch { return fallback; }
  // "/.//host" stays on this origin but normalizes to "//host".
  if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}
