import { Resolver } from "node:dns/promises";

/** Throwaway inboxes used to create spam accounts. */
const DOMAINS = new Set([
  "poudong.com", "paydayzone.com",
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "grr.la",
  "10minutemail.com", "temp-mail.org", "tempmail.com", "yopmail.com", "maildrop.cc",
  "trashmail.com", "throwawaymail.com", "getnada.com", "dispostable.com", "fakeinbox.com",
  "mintemail.com", "moakt.com", "emailondeck.com", "mohmal.com",
]);

// These providers rotate domains but keep the mail server. Both accounts behind
// the December 2026 comment spam used different domains on this one.
const MAIL_SERVERS = new Set(["138.197.231.202"]);

type Dns = Pick<Resolver, "resolveMx" | "resolve4">;

/** Fails open: a DNS problem must not stop real people from signing up. */
export async function isDisposableEmail(
  email: string,
  dns: Dns = new Resolver({ timeout: 1500, tries: 1 }),
): Promise<boolean> {
  const domain = email.split("@").pop()!.trim().toLowerCase();
  const labels = domain.split(".");
  if (labels.some((_, i) => DOMAINS.has(labels.slice(i).join(".")))) return true;
  try {
    const mx = await dns.resolveMx(domain);
    const ips = await Promise.all(mx.slice(0, 3).map((r) => dns.resolve4(r.exchange).catch(() => [])));
    return ips.flat().some((ip) => MAIL_SERVERS.has(ip));
  } catch {
    return false;
  }
}
