import type { Metadata } from "next";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { buildFounderViewWithSuggested, type ViewFounder } from "@/lib/queries/founderView";
import { prisma } from "@/lib/db";
import { founderLinks } from "@/lib/founder-links";
import { breadcrumb, SITE_NAME, SITE_URL, WEBSITE_ID } from "@/lib/seo/schema";
import FounderClientView from "./FounderClientView";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const pathFor = (username: string) => `/founder/${encodeURIComponent(username)}`;

const resolveFounder = cache(async (slug: string) => {
  const built = await buildFounderViewWithSuggested(slug);
  if (built) {
    if (slug !== built.view.username) permanentRedirect(pathFor(built.view.username));
    return built;
  }
  const key = slug.trim().replace(/^@/, "");
  const previous = await prisma.usernameRedirect.findFirst({
    where: { oldUsername: { equals: key, mode: "insensitive" } },
    select: { userId: true },
  });
  if (previous) {
    const current = await prisma.user.findFirst({
      where: {
        id: previous.userId, isProfilePublic: true,
        products: { some: { status: "LIVE", launchedAt: { lte: new Date() } } },
      },
      select: { username: true },
    });
    if (current && current.username !== slug) permanentRedirect(pathFor(current.username));
  }
  return null;
});

function snippet(text: string, limit: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  return clean.slice(0, limit - 1).replace(/\s+\S*$/, "").trimEnd() + "…";
}

function profileMeta(f: ViewFounder) {
  const names = f.products.slice(0, 2).map(p => p.name).join(" and ");
  const title = `${snippet(f.name, 40)} · ${snippet(names, 38)} | ${SITE_NAME}`;
  const summary = f.bio || `${f.name} launched ${names}. ${f.products[0].tagline}`;
  const description = snippet(summary.includes(f.name) ? summary : `${f.name} (${f.handle}) — ${summary}`, 160);
  return { title, description, url: SITE_URL + pathFor(f.username) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const built = await resolveFounder((await params).slug);
  if (!built) return { title: "Founder unavailable", robots: { index: false, follow: false } };
  const { title, description, url } = profileMeta(built.view);
  return {
    title, description, keywords: null, alternates: { canonical: url },
    openGraph: { type: "profile", url, title, description, siteName: SITE_NAME, username: built.view.username },
    twitter: { card: "summary_large_image", title, description, images: [`${url}/opengraph-image`] },
    robots: { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1 } },
  };
}

export default async function FounderPage({ params }: Props) {
  const built = await resolveFounder((await params).slug);
  if (!built) notFound();
  const { view: f, suggestedFounders } = built;
  const { title, description, url } = profileMeta(f);
  const personId = url + "#person";
  const sameAs = founderLinks(f).map(link => link.url);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage", "@id": url + "#profile", url, name: title, description,
        isPartOf: { "@id": WEBSITE_ID }, breadcrumb: { "@id": url + "#breadcrumb" },
        mainEntity: {
          "@type": "Person", "@id": personId, name: f.name, alternateName: f.handle,
          url, identifier: f.username, description: f.bio || description,
          image: f.image && /^https?:\/\//i.test(f.image) ? f.image : undefined,
          jobTitle: f.title || undefined, sameAs: sameAs.length ? sameAs : undefined,
        },
        hasPart: f.products.map(p => ({
          "@type": "CreativeWork", name: p.name, description: p.tagline,
          url: `${SITE_URL}/product/${encodeURIComponent(p.slug)}`,
          genre: p.category?.name, datePublished: p.launchedAt, creator: { "@id": personId },
        })),
      },
      {
        ...breadcrumb([
          { name: "Home", url: SITE_URL },
          { name: "Founders", url: SITE_URL + "/founders" },
          { name: f.name, url },
        ]),
        "@id": url + "#breadcrumb",
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <FounderClientView founder={f} suggestedFounders={suggestedFounders} />
    </>
  );
}
