import archive from "@/extensions/launchfeed-directory-assistant.zip?bin";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";

export async function GET() {
  const { user, status } = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null, { status: user ? 403 : status });
  return new Response(archive, { headers: {
    "Content-Type": "application/zip",
    "Content-Disposition": 'attachment; filename="launchfeed-directory-assistant.zip"',
    "Cache-Control": "private, no-store",
  } });
}
