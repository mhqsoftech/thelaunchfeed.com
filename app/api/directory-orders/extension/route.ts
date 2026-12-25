import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";

export async function GET() {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  const archive = await readFile(join(process.cwd(), "extensions", "launchfeed-directory-assistant.zip"));
  return new Response(new Uint8Array(archive), { headers: {
    "Content-Type": "application/zip",
    "Content-Disposition": 'attachment; filename="launchfeed-directory-assistant.zip"',
    "Cache-Control": "private, no-store",
  } });
}
