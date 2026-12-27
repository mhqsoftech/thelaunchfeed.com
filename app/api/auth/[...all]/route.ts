import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/better-auth";
import { withClientIp } from "@/lib/client-ip";
import { dashboards } from "@/lib/dashboard-urls";
import { withoutHostOnlySession } from "@/lib/session-cookies";

const handler = toNextJsHandler(auth);

// Sessions and rate limits need the visitor's IP, not Cloudflare's.
const respond = (response: Response) => (dashboards.enabled ? withoutHostOnlySession(response) : response);
export const GET = async (req: Request) => respond(await handler.GET(await withClientIp(req)));
export const POST = async (req: Request) => respond(await handler.POST(await withClientIp(req)));
