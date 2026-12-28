import { z } from "zod";
import { directoryAccess } from "@/lib/directory-orders/access";
import { rememberDirectories } from "@/lib/directory-orders/reminder";

const choice = z.object({
  submissionId: z.string().min(1).max(128),
  quantity: z.union([z.literal(0), z.literal(50), z.literal(110)]),
}).strict();

/** Remembers the directory package picked with a launch. Quantity 0 forgets it. */
export async function POST(request: Request) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const parsed = choice.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const saved = await rememberDirectories(user.id, parsed.data.submissionId, parsed.data.quantity);
  return new Response(null, { status: saved ? 204 : 404 });
}
