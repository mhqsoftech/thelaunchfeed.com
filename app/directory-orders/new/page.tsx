import Link from "@/components/ui/SiteLink";
import { notFound, redirect } from "next/navigation";
import MainLayoutShell from "@/app/MainLayoutShell";
import { directoryAccess } from "@/lib/directory-orders/access";
import { isAdminUser } from "@/lib/auth";
import { directoryCheckout, directoryMode } from "@/lib/directory-orders/payment";
import { ordersPaused } from "@/lib/directory-orders/settings";
import { prisma } from "@/lib/db";
import { orderFormPath, packages, pausedMessage } from "@/lib/directory-orders/shared";
import { webUrl, type Listing } from "@/lib/directory-orders/validation";
import OrderForm from "./OrderForm";

export const metadata = { title: "Order manual submissions", robots: { index: false } };

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ count?: string; submission?: string }> }) {
  const { count, submission } = await searchParams;
  const { user } = await directoryAccess();
  const plan = packages.find(p => p.quantity === Number(count));
  if (!plan) redirect("/pricing#directories");
  if (!user) redirect("/login?redirect=" + encodeURIComponent(orderFormPath(plan.quantity, submission)));
  const admin = isAdminUser(user);
  const paused = await ordersPaused();
  if (paused) return <MainLayoutShell rails={false}>
    <div className="max-w-xl mx-auto my-16 text-center bg-card border border-hairline p-10 rounded-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{pausedMessage}</h1>
      <Link className="inline-block text-signal" href="/directory-orders">View existing orders →</Link>
    </div>
  </MainLayoutShell>;
  const source = submission ? await prisma.submission.findFirst({
    where: { id: submission, ownerId: user.id },
    select: {
      name: true, websiteUrl: true, tagline: true, description: true, tags: true, logoUrl: true,
      videoUrl: true, screenshots: true, makerName: true, category: { select: { name: true } }, details: true,
    },
  }) : null;
  if (submission && !source) notFound();
  const d = source?.details && typeof source.details === "object" && !Array.isArray(source.details) ? source.details : {};
  const field = (s: unknown) => typeof s === "string" ? s.trim() : "";
  const url = (s: unknown) => webUrl.safeParse(s).data;
  const tiers = Array.isArray(d.pricingTiers) ? d.pricingTiers.flatMap(t =>
    t && typeof t === "object" && !Array.isArray(t) && field(t.price) ? [[field(t.name), field(t.price)].join(" ")] : []) : [];
  const listing: Listing = source ? {
    tagline: source.tagline, category: source.category?.name, keywords: source.tags.join(", ").slice(0, 1000),
    audience: field(d.targetAudience).slice(0, 1000), maker: source.makerName,
    features: Array.isArray(d.features) ? d.features.map(field).join("\n").slice(0, 3000) : "",
    plans: tiers.join(", ").slice(0, 2000), githubUrl: url(d.githubUrl), demoUrl: url(source.videoUrl || d.videoUrl),
    logoUrl: url(source.logoUrl), screenshots: source.screenshots.flatMap(s => url(s) ?? []).slice(0, 5),
  } : {};
  return <MainLayoutShell rails={false}>
    <div className="max-w-5xl mx-auto text-ink">
      <Link href="/pricing#directories" className="text-ink-dim hover:text-signal text-sm">← Directory pricing</Link>
      <h1 className="mt-5 text-3xl sm:text-4xl font-semibold tracking-tight">Prepare your listing</h1>
      <p className="mt-2 mb-7 text-ink-dim text-sm">{source ? "Review the details copied from your launch. Edits here apply only to this order." :
        "We’ll use these details for directory submissions. This order won’t create a Launch Feed listing."}</p>
      <OrderForm {...plan} admin={admin} available={admin || !!directoryCheckout(plan.quantity)} test={directoryMode() === "test_mode"} submissionId={submission} listing={listing} name={source?.name ?? ""}
        websiteUrl={source?.websiteUrl ?? ""} brief={(source?.description || field(d.overviewPitch)).slice(0, 5000)} />
      {source && <Link className="text-sm text-ink-dim underline" href="/profile?tab=products">Skip this add-on and view my launch</Link>}
    </div>
  </MainLayoutShell>;
}
