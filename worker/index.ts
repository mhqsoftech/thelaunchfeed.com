import handler from "vinext/server/fetch-handler";
import { VinextCachedResponse } from "@vinext/cloudflare/cache/cdn-adapter.worker";
import { renderHereWhenVersionsClash } from "./deploy-overlap";

const SITE = "https://thelaunchfeed.com";
/** Cron expression (cloudflare.config.ts) to the route it runs. */
const CRONS: Record<string, string> = {
  "* * * * *": "/api/cron",
};

interface Env {
  CRON_SECRET?: string;
}

/**
 * Cloudflare's visitor details under the header names the app reads. Anything a
 * visitor sent under those names is replaced, so none of them can be forged.
 */
function withVisitorHeaders(request: Request): Request {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    if (name.startsWith("x-vercel-") || name === "x-real-ip" || name === "forwarded") headers.delete(name);
  }
  const set = (name: string, value: unknown) =>
    typeof value === "string" && value ? headers.set(name, encodeURIComponent(value)) : headers.delete(name);

  const url = new URL(request.url);
  const ip = request.headers.get("cf-connecting-ip");
  for (const name of ["x-forwarded-for", "x-real-ip", "x-vercel-forwarded-for"]) {
    if (ip) headers.set(name, ip);
    else headers.delete(name);
  }
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.slice(0, -1));

  const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
  set("x-vercel-ip-country", cf?.country);
  set("x-vercel-ip-country-region", cf?.regionCode);
  set("x-vercel-ip-city", cf?.city);
  return new Request(request, { headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.href, 308);
    }
    const response = await handler.fetch(
      withVisitorHeaders(request),
      env,
      renderHereWhenVersionsClash(ctx, env, VinextCachedResponse)
    );
    if (!url.hostname.endsWith(".workers.dev")) return response;
    // Keep the test address out of search results.
    const copy = new Response(response.body, response);
    copy.headers.set("X-Robots-Tag", "noindex");
    return copy;
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const path = CRONS[controller.cron];
    if (!path) throw new Error(`No route for cron "${controller.cron}"`);
    const request = new Request(new URL(path, SITE), {
      headers: { authorization: `Bearer ${env.CRON_SECRET ?? ""}`, "x-cron-source": "cloudflare" },
    });
    const response = await handler.fetch(request, env, ctx);
    const body = await response.text();
    if (!response.ok) throw new Error(`Cron ${path} failed: ${response.status} ${body.slice(0, 300)}`);
    console.log(`Cron ${path}: ${body.slice(0, 300)}`);
  },
};
