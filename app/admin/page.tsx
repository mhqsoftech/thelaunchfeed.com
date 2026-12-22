import { connection } from "next/server";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { getCatalog } from "@/lib/directory-orders/catalog";
import AdminClientView from "./AdminClientView";

export const metadata = {
  title: "Admin - The Launch Feed",
  description: "Internal admin console for The Launch Feed.",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  await connection();
  const {user} = await directoryAccess();
  const adminId = user && isAdminUser(user) ? user.id : null;
  return <AdminClientView adminId={adminId} directoryCatalog={adminId ? await getCatalog() : []} />;
}
