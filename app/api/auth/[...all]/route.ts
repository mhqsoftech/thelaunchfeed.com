import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/better-auth";
import { withClientIp } from "@/lib/client-ip";

const handler = toNextJsHandler(auth);

// Sessions and rate limits need the visitor's IP, not Cloudflare's.
export const GET = async (req: Request) => handler.GET(await withClientIp(req));
export const POST = async (req: Request) => handler.POST(await withClientIp(req));
