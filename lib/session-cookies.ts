// Preserve the original precedence for browsers carrying both cookie prefixes.
export const sessionCookieNames = [
  "tlf.session_token",
  "__Secure-tlf.session_token",
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

type CookieStore = { get(name: string): { value: string } | undefined };

export function readSessionCookie(store: CookieStore) {
  for (const name of sessionCookieNames) {
    const value = store.get(name)?.value;
    if (value) return value;
  }
}

// Older first-party cookies may be URL-encoded or carry a signature suffix.
// Use these only for token lookups in the app's Session table.
export function appSessionTokens(value: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return [];
  }
  const plain = decoded.replace(/^s:/, "");
  return [...new Set([value, decoded, plain, plain.split(".")[0], value.split(".")[0]].filter(Boolean))];
}
