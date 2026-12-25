import type { DirectoryStage, Prisma } from "@prisma/client";
import { absUrl } from "@/lib/email/layout";
import { stages, submitted } from "./shared";

type ReportOrder = {
  name: string;
  websiteUrl: string;
  quantity: number;
  tasks: {
    position: number;
    domain: string | null;
    events: {
      id: string;
      domain: string;
      createdAt: Date;
      hasProof: boolean;
      stage: DirectoryStage;
      listingUrl: string | null;
    }[];
  }[];
};

function cell(value: string) {
  const line = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  // Quoting alone does not prevent spreadsheet software interpreting formulas.
  const safe = /^[=+@\-＝＋＠－]/u.test(line) ? "'" + line : line;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function submissionCsv(order: ReportOrder) {
  if (order.quantity !== 110 || order.tasks.length !== order.quantity) return null;
  const rows = [["No.", "Product", "Product website", "Directory", "Directory website",
    "Submission recorded (UTC)", "Status", "Screenshot proof (sign in)", "Published listing"]];
  const seen = new Set<string>();
  for (const task of order.tasks) {
    const domain = task.domain;
    if (!domain || seen.has(domain) || task.position !== rows.length) return null;
    seen.add(domain);
    const history = task.events.filter(e => e.domain === domain && submitted(e.stage));
    const proof = history.find(e => e.hasProof);
    const latest = history.at(-1);
    if (!proof || !latest) return null;
    rows.push([String(task.position), order.name, order.websiteUrl, domain, "https://" + domain,
      proof.createdAt.toISOString(), stages[latest.stage],
      absUrl("/api/directory-orders/proof/" + encodeURIComponent(proof.id) + "?view=1"),
      latest.stage === "LIVE" ? latest.listingUrl ?? "" : ""]);
  }
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

// Read metadata only. Freeze the event history at queue time for repeatable delivery retries.
export async function readReport(db: Prisma.TransactionClient, id: string, ownerId?: string, asOf?: Date) {
  const order = await db.directoryOrder.findFirst({
    where: { id, ownerId, status: "PAID", quantity: 110 },
    select: {
      name: true, websiteUrl: true, quantity: true,
      tasks: {
        orderBy: { position: "asc" },
        select: {
          position: true, domain: true,
          events: {
            where: {
              createdAt: asOf ? { lte: asOf } : undefined,
              OR: [{ hasProof: false }, { proof: { not: null } }],
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: { id: true, domain: true, createdAt: true, hasProof: true, stage: true, listingUrl: true },
          },
        },
      },
    },
  });
  return order && submissionCsv(order);
}

export const reportFilename = "launchfeed-110-directory-submissions.csv";
