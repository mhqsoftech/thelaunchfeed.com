import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MainLayoutShell from "@/app/MainLayoutShell";
import { directoryAccess } from "@/lib/directory-orders/access";
import { prisma } from "@/lib/db";
import { packages } from "@/lib/directory-orders/shared";
import OrderForm from "./OrderForm";

export const metadata = { title: "Order manual submissions", robots: { index: false } };

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ count?: string; submission?: string }> }) {
  const { count, submission } = await searchParams;
  const { user } = await directoryAccess();
  if (!user) notFound();
  const plan = packages.find(p => p.quantity === Number(count));
  if (!plan) redirect("/pricing#directories");
  const source = submission && await prisma.submission.findFirst({
    where: { id: submission, ownerId: user.id },
    select: { name: true, websiteUrl: true, tagline: true, description: true, tags: true, logoUrl: true },
  });
  if (submission && !source) notFound();
  return (
    <MainLayoutShell rails={false}>
      <div className="max-w-2xl mx-auto py-8 px-4 space-y-5 text-ink">
        <Link href="/pricing#directories" className="text-signal text-sm font-semibold">← Pricing</Link>
        <h1 className="font-display text-3xl font-bold">{plan.quantity} manual directory submissions</h1>
        <p className="text-sm text-ink-dim">
          {source ? "Your launch is separate. Review the details we copied from it." : "This private order won’t publish your product on The Launch Feed."}
          {" "}We’ll submit to {plan.quantity} directories within {plan.days} business days of order confirmation.
        </p>
        <OrderForm admin {...plan} submissionId={submission} name={source ? source.name : ""}
          websiteUrl={source ? source.websiteUrl : ""}
          brief={source ? [source.tagline, source.description, source.tags.join(", ")].filter(Boolean).join("\n\n").slice(0, 5000) : ""}
          assetUrl={source && source.logoUrl?.startsWith("https://") ? source.logoUrl : ""} />
        {source && <Link className="text-sm text-ink-dim underline" href="/profile?tab=products">Skip this add-on and view my launch</Link>}
      </div>
    </MainLayoutShell>
  );
}
