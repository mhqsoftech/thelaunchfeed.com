import { BlockList, isIP } from "node:net";

/**
 * Visitor IP behind Cloudflare → Vercel.
 *
 * Vercel sets x-vercel-forwarded-for / x-real-ip to whoever connected to it,
 * which is a Cloudflare edge for normal traffic. cf-connecting-ip carries the
 * visitor, but anyone reaching the deployment directly can forge it, so it is
 * trusted only when the connection really came from Cloudflare.
 */

// https://www.cloudflare.com/ips/
const CLOUDFLARE = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
  "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
  "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
  "2a06:98c0::/29", "2c0f:f248::/32",
];

const cloudflare = new BlockList();
for (const range of CLOUDFLARE) {
  const [net, prefix] = range.split("/");
  cloudflare.addSubnet(net, Number(prefix), net.includes(":") ? "ipv6" : "ipv4");
}

const isCloudflare = (ip: string) => cloudflare.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");

export function clientIp(h: Pick<Headers, "get">): string | null {
  const peer = [h.get("x-vercel-forwarded-for"), h.get("x-real-ip"), h.get("x-forwarded-for")]
    .map((value) => value?.split(",").pop()?.trim() ?? "")
    .find((ip) => isIP(ip));
  if (!peer) return null;
  if (!isCloudflare(peer)) return peer;
  const visitor = h.get("cf-connecting-ip")?.trim() ?? "";
  return isIP(visitor) ? visitor : peer;
}

/** Internal header Better Auth reads. The auth route always overwrites it. */
export const CLIENT_IP_HEADER = "x-tlf-client-ip";

/**
 * Rebuilds the request from its parts. Next.js hands route handlers a Proxy,
 * and on Node 24 (used by Vercel) `new Request(proxy)` throws. Node 22 allows it.
 */
export async function withClientIp(req: Request): Promise<Request> {
  const headers = new Headers(req.headers);
  headers.delete(CLIENT_IP_HEADER);
  const ip = clientIp(req.headers);
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(req.url, { method: req.method, headers, body: hasBody ? await req.arrayBuffer() : undefined });
}
