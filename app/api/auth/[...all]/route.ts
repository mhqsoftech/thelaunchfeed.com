import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/better-auth";
import { withClientIp } from "@/lib/client-ip";

const handler = toNextJsHandler(auth);

// Sessions and rate limits need the visitor's IP, not Cloudflare's.
export const GET = (req: Request) => handler.GET(withClientIp(req));
export const POST = (req: Request) => handler.POST(withClientIp(req));
