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

const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function sessionCookie(name: string, value: string, maxAge: number, domain?: string) {
  const secure = name.startsWith("__Secure-") || process.env.NODE_ENV === "production";
  return [
    `${name}=${value}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    ...(domain ? [`Domain=${domain}`] : []),
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

/** Set-Cookie values that sign the browser out, on one host or on the whole domain. */
export const expiredSessionCookies = (domain?: string) =>
  sessionCookieNames.map((name) => sessionCookie(name, "", 0, domain));

/**
 * Set-Cookie values that extend a sign-in to the dashboard subdomains. Sessions
 * from before those existed sit in a cookie only the main site receives. That
 * copy is removed first: some browsers treat the two as the same cookie.
 */
export function sharedSessionCookies(cookieHeader: string | null, domain: string): string[] {
  const sent = new Map<string, string>();
  for (const part of (cookieHeader ?? "").split(/;\s*/)) {
    const eq = part.indexOf("=");
    const name = part.slice(0, eq);
    if (eq > 0 && !sent.has(name)) sent.set(name, part.slice(eq + 1));
  }
  return sessionCookieNames.flatMap((name) => {
    const value = sent.get(name);
    return value ? [sessionCookie(name, "", 0), sessionCookie(name, value, SESSION_MAX_AGE, domain)] : [];
  });
}

/**
 * A fresh sign-in sets the domain-wide cookie. Drops an old main-site-only one
 * with it, because browsers would send that first and it may have expired.
 */
export function withoutHostOnlySession(response: Response): Response {
  const cookies = response.headers.getSetCookie();
  const replaced = sessionCookieNames.filter((name) => cookies.some((c) => c.startsWith(`${name}=`)));
  if (!replaced.length) return response;
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  for (const cookie of [...replaced.map((name) => sessionCookie(name, "", 0)), ...cookies]) headers.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
