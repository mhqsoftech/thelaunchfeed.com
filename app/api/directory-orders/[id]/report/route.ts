import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";
import { readReport, reportFilename } from "@/lib/directory-orders/report";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, status } = await directoryAccess();
  if (!user) return new Response(null, { status });
  const { id } = await params;
  const csv = await readReport(prisma, id, isAdminUser(user) ? undefined : user.id);
  if (!csv) return new Response(null, { status: 404 });
  return new Response(csv, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + reportFilename + '"',
    "Cache-Control": "private, no-store",
  } });
}
