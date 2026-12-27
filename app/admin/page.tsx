import { connection } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { loadAdminOverview } from "@/lib/admin-overview";
import { getCatalog } from "@/lib/directory-orders/catalog";
import { toUserSession } from "@/lib/user-session";
import AdminClientView from "./AdminClientView";
import { COMPACT_COOKIE } from "./ui";

export const metadata = {
  title: "Admin - The Launch Feed",
  description: "Internal admin console for The Launch Feed.",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  await connection();
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()]);
  const admin = !!user && isAdminUser(user);

  // Not awaited: the console shows at once and these two stream in behind it.
  const overview = admin
    ? loadAdminOverview().catch((err) => {
        console.error("[admin] overview failed:", err);
        return null;
      })
    : null;
  const directoryCatalog = admin
    ? getCatalog().catch((err) => {
        console.error("[admin] directory catalog failed:", err);
        return null;
      })
    : null;

  return (
    <AdminClientView
      adminId={admin ? user.id : null}
      initialSession={user ? toUserSession(user, []) : null}
      compact={jar.get(COMPACT_COOKIE)?.value === "1"}
      overview={overview}
      directoryCatalog={directoryCatalog}
    />
  );
}
