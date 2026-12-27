"use server";

import { requireAdmin } from "@/lib/auth";
import { loadAdminOverview, type AdminOverview } from "@/lib/admin-overview";

export async function getAdminOverview(): Promise<AdminOverview> {
  await requireAdmin();
  return loadAdminOverview();
}
