import { redirect } from "next/navigation";
import MainLayoutShell from "@/app/MainLayoutShell";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { getCatalog } from "@/lib/directory-orders/catalog";
import OrderDashboard from "./OrderDashboard";

export const metadata = { title: "My directory orders", robots: { index: false } };

export default async function Orders({ searchParams }: { searchParams: Promise<{ order?: string; cancelled?: string }> }) {
  const { order, cancelled } = await searchParams;
  const { user } = await directoryAccess();
  if (!user) {
    const target = "/directory-orders" + (order ? "?order=" + encodeURIComponent(order) : "");
    redirect("/login?redirect=" + encodeURIComponent(target));
  }
  const admin = isAdminUser(user);
  return (
    <MainLayoutShell rails={false}>
      <section className="max-w-5xl mx-auto py-3 space-y-6 text-ink">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Directory orders</h1>
        <OrderDashboard orderId={order} cancelled={!!cancelled} canEdit={admin} catalog={admin ? await getCatalog() : []} />
      </section>
    </MainLayoutShell>
  );
}
