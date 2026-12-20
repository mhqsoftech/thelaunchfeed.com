import { connection } from "next/server";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import catalog from "@/lib/directory-orders/catalog.json";
import AdminClientView from "./AdminClientView";

export const metadata = {
  title: "Admin - The Launch Feed",
  description: "Internal admin console for The Launch Feed.",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  await connection();
  const user = await getCurrentUser();
  const adminId = user && isAdminUser(user) ? user.id : null;
  return <AdminClientView adminId={adminId} directoryCatalog={adminId ? catalog : []} />;
}
