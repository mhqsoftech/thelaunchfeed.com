import { notFound } from "next/navigation";
import MainLayoutShell from "@/app/MainLayoutShell";
import { directoryAccess } from "@/lib/directory-orders/access";
import catalog from "@/lib/directory-orders/catalog.json";
import OrderDashboard from "./OrderDashboard";

export const metadata = { title: "My directory orders", robots: { index: false } };

export default async function Orders({ searchParams }: { searchParams: Promise<{ order?: string; cancelled?: string }> }) {
  const { order, cancelled } = await searchParams;
  const { user } = await directoryAccess();
  if (!user) notFound();
  return (
    <MainLayoutShell rails={false}>
      <section className="max-w-5xl mx-auto py-3 space-y-6 text-ink">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Directory orders</h1>
        <OrderDashboard orderId={order} cancelled={!!cancelled} canEdit catalog={catalog} />
      </section>
    </MainLayoutShell>
  );
}
