import type { DirectoryStage } from "@prisma/client";

export const packages = [
  { quantity: 50, price: 49, days: 5 },
  { quantity: 110, price: 99, days: 10 },
] as const;

/**
 * What customers can realistically expect, as estimates. Public campaigns see
 * roughly half their submissions published, and DR gains shrink as a site's DR
 * grows. Kept below the gains other services advertise, because many free
 * listings are nofollow. Revisit once enough of our own orders have results.
 */
export const expectations = {
  50: { published: "About 20 to 30", newSite: "+3 to +10", growing: "+1 to +4", established: "0 to +1" },
  110: { published: "About 45 to 65", newSite: "+5 to +15", growing: "+2 to +6", established: "0 to +2" },
} satisfies Record<(typeof packages)[number]["quantity"], Record<"published" | "newSite" | "growing" | "established", string>>;

export const stages = {
  QUEUED: "Queued",
  WORKING: "In progress",
  BLOCKED: "Blocked",
  SUBMITTED: "Submitted",
  LIVE: "Published",
  DECLINED: "Declined",
} satisfies Record<DirectoryStage, string>;

export function submitted(stage: DirectoryStage) {
  return stage === "SUBMITTED" || stage === "LIVE" || stage === "DECLINED";
}

export function orderFormPath(count: number, submissionId?: string) {
  const params = new URLSearchParams({ count: String(count) });
  if (submissionId) params.set("submission", submissionId);
  return "/directory-orders/new?" + params;
}

/** Browser helper: remembers the package picked with a launch, or forgets it when quantity is 0. */
export async function saveDirectoryChoice(submissionId: string, quantity: number) {
  try {
    const res = await fetch("/api/directory-orders/reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submissionId, quantity }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Start counting on the next weekday. UTC gives admins and customers one date.
export function dueDate(start: string, quantity: number) {
  let days = packages.find(p => p.quantity === quantity)!.days;
  const date = new Date(start);
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) days--;
  }
  return date;
}

export function submissionDue(start: string, quantity: number) {
  return dueDate(start, quantity).toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "medium" });
}

export const pausedMessage = "Currently not accepting directory submission orders.";
export const defaultMail = {
  subject: "{{product}} · {{quantity}} directory submissions complete",
  body: "Hi {{name}},\n\nWe’ve submitted {{product}} to {{quantity}} directories. You can review every submission, its current status and screenshot proof in your order.\n\nThanks for launching with us!\nThe Launch Feed",
};
export type MailTemplate = typeof defaultMail;
export const catalogTarget = 150;
export const cmsPlatforms = ["WordPress", "Webflow", "Shopify", "Framer", "Wix", "Squarespace", "Ghost", "Custom CMS", "Other"] as const;
export type DirectorySettings = { cmsInviteEmail: string; cmsSource: "dashboard" | "environment" | "off"; paused: boolean; automatic: boolean; template: MailTemplate };
export function fillTemplate(template: MailTemplate, values: { product: string; quantity: number; name: string }) {
  const format = (text: string) => text.replace(/\{\{(name|quantity|product)\}\}/g,
    (_, key: keyof typeof values) => String(values[key]).replace(/[\r\n]+/g, " "));
  return { subject: format(template.subject).slice(0, 240), body: format(template.body) };
}

export const listingLabels = {
  tagline: "Tagline", category: "Category", keywords: "Keywords", audience: "Target audience",
  features: "Key features", pricing: "Pricing model", plans: "Plans and starting price",
  platforms: "Supported platforms", demoUrl: "Product demo URL", pricingUrl: "Pricing URL",
  maker: "Founder or company", companyLocation: "Company location", contact: "Public contact email",
  socialUrl: "Social profile URL", githubUrl: "Repository URL", exclusions: "Directories to skip",
  notes: "Private instructions",
};

export const pricingModels = ["Free", "Freemium", "Free trial", "Subscription", "One-time", "Usage-based", "Contact sales", "Other"];
export const directoryFields = [
  "name", "brief", "tagline", "category", "keywords", "audience", "features", "pricing",
  "plans", "platforms", "demoUrl", "pricingUrl", "maker", "companyLocation", "contact",
  "socialUrl", "githubUrl", "assetUrl",
] as const;
