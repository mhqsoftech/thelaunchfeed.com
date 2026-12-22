/**
 * Accepts what people actually type or paste ("acme.com", "www.acme.com",
 * "github.com/you/repo") and returns a full URL, or null if it can't be one.
 */
export function normalizeProductUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const { hostname, username } = new URL(withScheme);
    return hostname.includes(".") && !hostname.endsWith(".") && !username ? withScheme : null;
  } catch {
    return null;
  }
}
