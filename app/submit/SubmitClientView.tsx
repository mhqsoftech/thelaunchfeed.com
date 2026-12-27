"use client";

import { packages, orderFormPath, pausedMessage } from "@/lib/directory-orders/shared";
import { LaunchTime, LocalReleaseDate } from "@/components/ui/LaunchTime";
import { withLaunchTime } from "@/components/ui/withLaunchTime";
import React, { useState, useEffect } from "react";
import Link from "@/components/ui/SiteLink";
import MainLayoutShell from "../MainLayoutShell";
import { AutofillStart, AutofillStartRail, normalizeProductUrl } from "./AutofillStart";
import { emptyAutofillBaseline, mergeAutofill } from "./mergeAutofill";
import { captureHomepage, loadFirstImage, loadLogo, placeSnapshot } from "./autofillImages";
import { slugify, getStoredSession, saveSession } from "../data";
import {
  createSubmission,
  getEditablePayload,
  updateMySubmission,
  updateMyProduct,
  type EditablePayload,
  type SubmissionConflict,
} from "@/app/actions/submissions";
import { useSearchParams } from "next/navigation";
import { listCategories } from "@/app/actions/categories";
import { savePaymentApiKey } from "@/app/actions/revenue";
import SubmissionTimer from "../components/SubmissionTimer";
import { LaunchFeedLogo } from "@/components/ui/LaunchFeedLogo";
import { FreeLaunchPanel } from "@/components/submit/FreeLaunchPanel";
import { NextLaunchCountdown } from "@/components/ui/NextLaunchCountdown";
import { RocketIcon } from "@/components/ui/RocketLaunch";

type QueuedSubmission = {
  id: string;
  scheduledFor: string;
  launchTier?: 0 | 5 | 10;
  productName?: string;
  isPaid?: boolean;
};
import { convertImageFileToAvifDataUrl } from "../lib/avifConverter";
import {
  REVENUE_PROVIDERS,
  PaymentProviderLogo,
  findRevenueProvider,
} from "../lib/revenueTelemetrySDK";

/** Shown when autofill can't run; raw provider errors never reach visitors. */
/**
 * The revenue SDK step (section 06) is hidden from makers for now. Flip to
 * true to bring it back; the step list, progress and numbering follow.
 */
const SHOW_REVENUE_SDK = false;
/** Steps shown in the form, in order. */
const VISIBLE_STEPS = SHOW_REVENUE_SDK ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 7];
/** Display number for a step ("06" for FAQ when the SDK step is hidden). */
const stepNo = (step: number) => String(VISIBLE_STEPS.indexOf(step) + 1).padStart(2, "0");

const AUTOFILL_MANUAL_NOTICE = "Autofill isn't available right now. Please enter your product details manually below.";

/** Shown before submitting and on the confirmation screen. */
const MANUAL_REVIEW_NOTICE =
  "Every submission is reviewed manually by the platform owner before it goes live. Once approved, your product is published no later than 6:00 AM IST on your launch day.";

/** An autofill message our API chose to show the visitor. */
class AutofillNotice extends Error {}

/** Drafts are cached in localStorage — never let a payment API key land there. */
function secretFreeJson(value: unknown): string {
  return JSON.stringify(value, (k, v) => (k === "apiKey" || k === "apiSecret" ? "" : v));
}

// Merges two comma-separated strings, deduping case-insensitively, keeping the
// first source's ordering. Used to union the deterministic architecture probe's
// values with the AI extractor's inferences without producing duplicates.
function joinNonEmpty(...parts: (string | undefined | null)[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    if (!p) continue;
    for (const raw of p.split(",")) {
      const t = raw.trim();
      if (!t) continue;
      const k = t.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t);
    }
  }
  return out.join(", ");
}

/**
 * Broadcast channels CTA — shown right after a successful submission or edit.
 * The point: the founder just committed a product to the queue; the natural next
 * beat is telling them where they can *watch* it broadcast at 06:00 IST and
 * where they'll get pinged when it goes live. Kept visually loud so it competes
 * with the action buttons for attention without pushing them off the fold.
 */
function BroadcastChannelsCTA({ productName, mode }: { productName: string; mode: "new" | "edit" }) {
  const label = productName?.trim() || "Your product";
  const channels = [
    {
      key: "whatsapp",
      name: "WhatsApp",
      handle: "Launch Feed · daily group",
      href: "https://chat.whatsapp.com/HxTenCRhtHa9PIviuQNl9U",
      accent: "text-emerald-400 group-hover:text-emerald-300",
      dot: "bg-emerald-400",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
          <path d="M20.52 3.48A11.9 11.9 0 0012.02 0C5.4 0 .07 5.35.07 11.94c0 2.1.55 4.15 1.6 5.96L0 24l6.28-1.64a11.93 11.93 0 005.73 1.46h.01c6.62 0 11.95-5.35 11.95-11.94a11.85 11.85 0 00-3.45-8.4zM12.02 21.8h-.01a9.83 9.83 0 01-5.02-1.37l-.36-.22-3.73.98 1-3.64-.24-.37a9.86 9.86 0 01-1.5-5.24C2.16 6.5 6.57 2.1 12.03 2.1c2.63 0 5.1 1.02 6.96 2.88a9.75 9.75 0 012.87 6.94c0 5.45-4.4 9.88-9.84 9.88zm5.4-7.4c-.29-.15-1.72-.85-1.99-.94-.27-.1-.47-.15-.66.15-.2.3-.75.94-.92 1.14-.17.2-.34.22-.63.07-.29-.15-1.24-.46-2.36-1.47-.87-.78-1.46-1.74-1.63-2.03-.17-.3-.02-.46.13-.6.13-.13.29-.34.44-.51.15-.17.19-.29.29-.49.1-.2.05-.37-.03-.51-.07-.15-.66-1.6-.91-2.19-.24-.58-.49-.5-.66-.51h-.57c-.19 0-.51.07-.78.37s-1.03 1.01-1.03 2.46 1.05 2.85 1.2 3.05c.14.2 2.07 3.17 5.01 4.44.7.3 1.25.48 1.68.62.7.22 1.35.19 1.86.12.57-.09 1.72-.7 1.97-1.38.24-.68.24-1.26.17-1.38-.07-.12-.27-.19-.56-.34z" />
        </svg>
      ),
    },
    {
      key: "telegram",
      name: "Telegram",
      handle: "t.me/thelaunchfeed",
      href: "https://t.me/thelaunchfeed",
      accent: "text-sky-400 group-hover:text-sky-300",
      dot: "bg-sky-400",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.24 3.64 11.94c-.88-.25-.89-.86.2-1.3L19.83 4.6c.73-.33 1.43.18 1.15 1.3l-3.05 14.37c-.19.94-.72 1.17-1.47.73l-4.03-2.98-1.94 1.88c-.22.22-.4.4-.83.4z" />
        </svg>
      ),
    },
    {
      key: "x",
      name: "X",
      handle: "@thelaunchfeed",
      href: "https://x.com/thelaunchfeed",
      accent: "text-ink group-hover:text-signal",
      dot: "bg-ink",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
          <path d="M18.244 2H21l-6.53 7.463L22 22h-6.828l-4.79-6.263L4.8 22H2l7.02-8.02L2 2h6.914l4.36 5.76L18.245 2zm-1.194 18.303h1.882L7.05 3.63H5.033l12.017 16.673z" />
        </svg>
      ),
    },
    {
      key: "bluesky",
      name: "Bluesky",
      handle: "@thelaunchfeed.bsky.social",
      href: "https://bsky.app/profile/thelaunchfeed.bsky.social",
      accent: "text-blue-400 group-hover:text-blue-300",
      dot: "bg-blue-400",
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
          <path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-8.001C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.911.58-7.386 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 01-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.235C16.046 4.747 13.087 8.687 12 10.8z" />
        </svg>
      ),
    },
  ] as const;

  const headline =
    mode === "edit"
      ? `Stay in the loop — every update to ${label} broadcasts here.`
      : `Watch ${label} go live at 06:00 IST — in real time, on the channel of your choice.`;

  return (
    <div className="relative border border-signal/40 bg-gradient-to-br from-signal/[0.08] via-void to-void p-5 sm:p-6 w-full space-y-4 overflow-hidden">
      {/* Ambient radar-wave motif — subtle, purely decorative. */}
      <div className="pointer-events-none absolute -top-10 -right-10 w-40 h-40 opacity-30" aria-hidden>
        <span className="absolute inset-0 rounded-full border border-signal animate-ping" />
        <span
          className="absolute inset-0 rounded-full border border-signal animate-ping"
          style={{ animationDelay: "0.9s", animationDuration: "2.6s" }}
        />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-signal" />
      </div>

      <div className="relative flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-signal">
        <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
        <span>◉ Join the broadcast</span>
      </div>

      <p className="relative text-sm sm:text-[15px] text-ink leading-relaxed font-mono">
        {headline.split(label).map((part, i, arr) => (
          <React.Fragment key={i}>
            {part}
            {i < arr.length - 1 && <strong className="text-signal font-bold">{label}</strong>}
          </React.Fragment>
        ))}
      </p>

      <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2">
        {channels.map((c) => (
          <a
            key={c.key}
            href={c.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col items-start gap-1.5 p-3 border border-hairline bg-void hover:border-signal hover:bg-signal/5 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
          >
            <span className={`flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest ${c.accent}`}>
              {c.icon}
              <span>{c.name}</span>
            </span>
            <span className="text-[11px] font-mono text-ink font-bold group-hover:text-signal transition-colors truncate w-full">
              {c.handle} <span className="inline-block group-hover:translate-x-0.5 transition-transform">↗</span>
            </span>
          </a>
        ))}
      </div>

      <p className="relative text-[10px] font-mono uppercase tracking-widest text-ink-faint">
        {mode === "edit"
          ? "◼ WhatsApp · Telegram · X · Bluesky — every update, every leaderboard change"
          : "◼ Free · No spam · Unsubscribe any time · Also on email · rss · atom"}
      </p>
    </div>
  );
}

function PixelatedShipmentBox({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <rect x="1" y="2" width="14" height="12" fill="currentColor" fillOpacity="0.2" />
      <rect x="1" y="2" width="14" height="1" fill="currentColor" />
      <rect x="1" y="13" width="14" height="1" fill="currentColor" />
      <rect x="1" y="2" width="1" height="12" fill="currentColor" />
      <rect x="14" y="2" width="1" height="12" fill="currentColor" />
      <rect x="8" y="2" width="1" height="12" fill="currentColor" />
      <rect x="1" y="7" width="14" height="1" fill="currentColor" />
      <rect x="3" y="4" width="3" height="2" fill="currentColor" />
    </svg>
  );
}

function BrutalistCategorySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [categories, setCategories] = React.useState<readonly string[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const rows = await listCategories();
        if (!cancelled) setCategories(rows.map((r) => r.name));
      } catch {
        // fall back to the static list if the DB is unreachable during dev
      }
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
    };
  }, []);

  return (
    <div className="relative font-mono text-xs">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink text-left flex items-center justify-between hover:border-ink transition-colors cursor-pointer"
      >
        <span className="font-bold tracking-wider uppercase">
          {value || "Select Category"}
        </span>
        <svg
          className={`w-3.5 h-3.5 text-ink-dim transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="square" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute top-full left-0 right-0 mt-1 z-50 border border-hairline bg-surface max-h-60 overflow-y-auto no-scrollbar divide-y divide-hairline/50">
            {categories.map((cat, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onChange(cat);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs font-mono transition-colors cursor-pointer uppercase flex items-center justify-between ${
                  value === cat
                    ? "bg-ink text-void font-bold"
                    : "text-ink hover:bg-raised"
                }`}
              >
                <span>{cat}</span>
                {value === cat && (
                  <span className="text-[10px] uppercase font-bold">[SELECTED]</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function BrutalistProviderSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const selectedProv =
    REVENUE_PROVIDERS.find(
      (p) => p.id === value || p.name === value || p.id === value?.toLowerCase()
    ) || REVENUE_PROVIDERS[0];

  return (
    <div className="relative font-mono text-xs">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink text-left flex items-center justify-between hover:border-ink transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <PaymentProviderLogo id={selectedProv.id} className="w-4 h-4 shrink-0" />
          <span className="font-bold tracking-wider uppercase truncate">
            {selectedProv.name} ({selectedProv.sdkName})
          </span>
        </div>
        <svg
          className={`w-3.5 h-3.5 text-ink-dim transition-transform shrink-0 ${
            isOpen ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="square" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute top-full left-0 right-0 mt-1 z-50 border border-hairline bg-surface max-h-64 overflow-y-auto no-scrollbar divide-y divide-hairline/50">
            {REVENUE_PROVIDERS.map((prov) => (
              <button
                key={prov.id}
                type="button"
                onClick={() => {
                  onChange(prov.id);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2.5 text-left text-xs font-mono transition-colors cursor-pointer uppercase flex items-center justify-between ${
                  selectedProv.id === prov.id
                    ? "bg-ink text-void font-bold"
                    : "text-ink hover:bg-raised"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PaymentProviderLogo id={prov.id} className="w-4 h-4 shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold">{prov.name}</span>
                    <span className="text-[10px] opacity-70 font-mono normal-case">
                      {prov.sdkName}
                    </span>
                  </div>
                </div>
                {selectedProv.id === prov.id && (
                  <span className="text-[10px] uppercase font-bold shrink-0">[SELECTED]</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export interface ProductProfileData {
  name: string;
  tagline: string;
  category: string;
  makerName: string;
  makerHandle: string;
  websiteUrl: string;
  videoUrl: string;
  githubUrl: string;
  revenue: string;
  overviewPitch: string;
  feature1: string;
  feature2: string;
  feature3: string;
  targetAudience: string;
  freePlan: string;
  proPlan: string;
  enterprisePlan: string;
  techStack: string;
  infraHosting: string;
  apiUrl: string;
  securityStandards: string;
  originStory: string;
  makerThesis: string;
  latestVersion: string;
  latestChangelog: string;
  roadmapQ3: string;
  roadmapQ4: string;
  pricingPartner: string;
  apiKey: string;
  revenueVerified: boolean;
  tags: string;
  faq1Q: string;
  faq1A: string;
  faq2Q: string;
  faq2A: string;
  supportEmail: string;
}

export function parseTags(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((t) => (typeof t === "string" ? t.trim().toLowerCase().replace(/^#+/, "") : ""))
          .filter((t) => t.length > 0 && t.length <= 60),
      ),
    ).slice(0, 30);
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((t) => t.trim().toLowerCase().replace(/^#+/, ""))
          .filter((t) => t.length > 0 && t.length <= 60),
      ),
    ).slice(0, 30);
  }
  return [];
}

export function formatTagsToString(raw: unknown): string {
  if (!raw) return "";
  if (Array.isArray(raw)) {
    return raw.filter(Boolean).join(", ");
  }
  if (typeof raw === "string") {
    return raw;
  }
  return "";
}

export function normalizeVideoUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

const EMPTY_PROFILE: ProductProfileData = {
  name: "",
  tagline: "",
  category: "",
  makerName: "",
  makerHandle: "",
  websiteUrl: "",
  videoUrl: "",
  githubUrl: "",
  revenue: "",
  overviewPitch: "",
  feature1: "",
  feature2: "",
  feature3: "",
  targetAudience: "",
  freePlan: "",
  proPlan: "",
  enterprisePlan: "",
  techStack: "",
  infraHosting: "",
  apiUrl: "",
  securityStandards: "",
  originStory: "",
  makerThesis: "",
  latestVersion: "",
  latestChangelog: "",
  roadmapQ3: "",
  roadmapQ4: "",
  pricingPartner: "",
  apiKey: "",
  revenueVerified: false,
  tags: "",
  faq1Q: "",
  faq1A: "",
  faq2Q: "",
  faq2A: "",
  supportEmail: "",
};

export default function SubmitClientView({
  initialProductData,
  onSaveProduct,
  isEmbeddedMode = false,
  directoryAccess = false,
  directoryAdmin = false,
  directoryTest = false,
  directoryPaused = false,
  footer,
}: {
  initialProductData?: any;
  onSaveProduct?: (updatedProduct: any) => void;
  isEmbeddedMode?: boolean;
  directoryAccess?: boolean;
  directoryAdmin?: boolean;
  directoryTest?: boolean;
  directoryPaused?: boolean;
  /** Server-rendered content under the form (the page's FAQ). */
  footer?: React.ReactNode;
} = {}) {
  const [autofillUrl, setAutofillUrl] = useState("");
  // The visitor chose (or was sent) past the URL-first start screen to the full form.
  const [manualEntry, setManualEntry] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isExecutingSdk, setIsExecutingSdk] = useState(false);
  const [sdkLog, setSdkLog] = useState("");
  const [activeTab, setActiveTab] = useState<"builder" | "preview">("builder");
  const [submitted, setSubmitted] = useState(false);
  const [queuedSubmission, setQueuedSubmission] = useState<QueuedSubmission | null>(null);
  const [updatedProductSlug, setUpdatedProductSlug] = useState<string | null>(null);

  // 360-Degree Product Details Form State — starts empty or with initialProductData.
  const [formData, setFormData] = useState(EMPTY_PROFILE);

  // /submit?edit=<sub:id | prod:id> or ?auto_submit=1 support
  const searchParams = useSearchParams();
  const editParam = searchParams?.get("edit") || null;
  const autoSubmitParam = searchParams?.get("auto_submit") || null;
  const autoSaveDraftParam = searchParams?.get("auto_save_draft") || null;
  const [editTarget, setEditTarget] = useState<EditablePayload | null>(null);
  // Start in the "finalizing" state immediately when returning from sign-in
  // so the user never sees the empty form flash before the auto-submit effect
  // takes over.
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(autoSubmitParam === "1");
  const [autoSubmitStage, setAutoSubmitStage] = useState<
    "restoring" | "authenticating" | "creating" | "redirecting_payment" | "done"
  >("restoring");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const autoSubmittedRef = React.useRef(false);
  const autoSavedDraftRef = React.useRef(false);
  const isSubmittingRef = React.useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  // When editing an existing DRAFT row, this ref flips true right before we
  // submit if the founder clicked the "Update Draft" button. The submit handler
  // reads it in its edit-mode branch to pass keepAsDraft to updateMySubmission
  // (so the row stays a draft instead of being promoted to SCHEDULED) and to
  // suppress the "Queued for launch" success screen.
  const keepAsDraftIntentRef = React.useRef(false);
  const [isUpdatingDraft, setIsUpdatingDraft] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submissionConflict, setSubmissionConflict] = useState<SubmissionConflict | null>(null);

  const isEditMode = Boolean(onSaveProduct || editTarget || editParam);

  // After a product is submitted or saved as a draft, the founder lands on
  // their profile's Products tab, which lists drafts and queued launches.
  // replace(), not assign(): Back must not return to ?auto_submit=1 / a
  // checkout-return URL and re-run those flows.
  const [directoryCount, setDirectoryCount] = useState(0);
  const goToProfile = (notice: "queued" | "draft" | "paid" | "unpaid", submissionId?: string) => {
    if (directoryAccess && submissionId) {
      let count = directoryCount;
      try {
        count ||= Number(sessionStorage.getItem("tlf_directory_count"));
        sessionStorage.removeItem("tlf_directory_count");
      } catch {}
      if (packages.some(plan => plan.quantity === count)) {
        window.location.replace(orderFormPath(count, submissionId));
        return;
      }
    }
    window.location.replace(`/profile?tab=products&notice=${notice}`);
  };

  const [faqs, setFaqs] = useState<{ q: string; a: string }[]>([{ q: "", a: "" }]);

  const [pricingTiers, setPricingTiers] = useState<{ name: string; price: string; specs: string }[]>([
    { name: "Free", price: "", specs: "" },
    { name: "Pro", price: "", specs: "" },
    { name: "Enterprise", price: "", specs: "" },
  ]);

  const [features, setFeatures] = useState<string[]>(["", "", ""]);

  // Launch tier selection ($0 / $5 / $10) — $10 Premium Spotlight selected by default
  const [launchTier, setLaunchTier] = useState<0 | 5 | 10>(10);
  // /pricing links here with ?plan=0|5|10 to preselect a launch tier.
  useEffect(() => {
    const plan = searchParams?.get("plan");
    if (plan === "0" || plan === "5" || plan === "10") setLaunchTier(Number(plan) as 0 | 5 | 10);
  }, [searchParams]);
  // Free ($0) launches unlock only after the badge + 3 upvotes requirements.
  const [freeQualified, setFreeQualified] = useState(false);
  const handleFreeQualified = React.useCallback((q: boolean) => setFreeQualified(q), []);
  // Saving a draft or rejected submission puts it (back) in the queue, so a
  // free launch must meet the requirements there too — unless that row is
  // already paid for or already qualified (mirrors updateMySubmission).
  const editDetails = (editTarget?.details ?? {}) as { isPaidPlacement?: boolean; freeLaunch?: { qualified?: boolean } };
  const editEntersQueue =
    editTarget?.kind === "submission" && (editTarget.status === "DRAFT" || editTarget.status === "REJECTED");
  const needsFreeGate =
    !isEmbeddedMode &&
    launchTier === 0 &&
    (!isEditMode || (editEntersQueue && !editDetails.isPaidPlacement && !editDetails.freeLaunch?.qualified));
  const freeLocked = needsFreeGate && !freeQualified;

  // Ownership & Authorization Confirmation State
  const [isAuthorizedConfirmed, setIsAuthorizedConfirmed] = useState(false);

  // Product Thumbnail AVIF State
  const [thumbnailAvif, setThumbnailAvif] = useState<string>("");
  const [avifMeta, setAvifMeta] = useState<{ sizeKb: number; format: string } | null>(null);
  const [isConvertingAvif, setIsConvertingAvif] = useState(false);

  // Optional Revenue SDK Toggle State
  const [enableRevenueSdk, setEnableRevenueSdk] = useState(false);

  // Gallery Screenshots AVIF State
  const [galleryAvif, setGalleryAvif] = useState<string[]>([]);
  const [isConvertingGallery, setIsConvertingGallery] = useState(false);
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);
  const [snapshotFailed, setSnapshotFailed] = useState(false);

  // 1. Initial Load & Draft Restoration (preserved when not logged in or on refresh)
  useEffect(() => {
    if (initialProductData || editParam || isEmbeddedMode || draftLoaded) return;

    try {
      const raw = localStorage.getItem("tlf_pending_submission") || localStorage.getItem("tlf_submit_draft");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.formData && parsed.formData.name) {
          setFormData(parsed.formData);
          if (parsed.thumbnailAvif) setThumbnailAvif(parsed.thumbnailAvif);
          if (Array.isArray(parsed.galleryAvif) && parsed.galleryAvif.length > 0) {
            setGalleryAvif(parsed.galleryAvif);
          }
          if (Array.isArray(parsed.features) && parsed.features.length > 0) {
            setFeatures(parsed.features);
          }
          if (Array.isArray(parsed.pricingTiers) && parsed.pricingTiers.length > 0) {
            setPricingTiers(parsed.pricingTiers);
          }
          if (Array.isArray(parsed.faqs) && parsed.faqs.length > 0) {
            setFaqs(parsed.faqs);
          }
          if (parsed.autofillUrl) setAutofillUrl(parsed.autofillUrl);
          if (parsed.isAuthorizedConfirmed !== undefined) {
            setIsAuthorizedConfirmed(Boolean(parsed.isAuthorizedConfirmed));
          }
          if (parsed.launchTier !== undefined) {
            setLaunchTier(parsed.launchTier);
          }
        }
      }
    } catch {}
    setDraftLoaded(true);
  }, [initialProductData, editParam, isEmbeddedMode, draftLoaded]);

  // Handle Dodo checkout return verification for paid submissions
  useEffect(() => {
    const checkoutParam = searchParams?.get("checkout");
    const subIdParam = searchParams?.get("submissionId");
    const purchaseIdParam = searchParams?.get("purchaseId");
    const paymentIdParam = searchParams?.get("payment_id");
    const tierParam = (Number(searchParams?.get("tier")) || 0) as 0 | 5 | 10;

    if (checkoutParam === "success" && subIdParam) {
      fetch("/api/checkout/dodo/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: subIdParam,
          purchaseId: purchaseIdParam,
          paymentId: paymentIdParam,
          tier: tierParam || 5,
          returnTo: "submit",
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.submission) {
            setQueuedSubmission({
              id: subIdParam,
              scheduledFor: data.submission.scheduledFor,
              launchTier: tierParam || 5,
              productName: data.submission.name,
              isPaid: true,
            });
            if (data.submission.name) {
              setFormData((prev) => ({ ...prev, name: data.submission.name }));
            }
            setSubmitted(true);
            try {
              localStorage.removeItem("tlf_pending_submission");
              localStorage.removeItem("tlf_submit_draft");
            } catch {}
            goToProfile("paid", subIdParam);
          } else {
            // Payment not confirmed — the launch stays a held draft.
            goToProfile("unpaid");
          }
        })
        .catch((err) => {
          console.error("[Submit] Failed to verify submission checkout:", err);
        });
    }
  }, [searchParams]);

  // 2. Continuous Auto-Save Draft to LocalStorage
  useEffect(() => {
    if (isEmbeddedMode || editParam || submitted) return;
    // The form is still empty on the first run. Saving that would delete the
    // draft that the steps below submit or save once someone has signed in.
    if (!draftLoaded && !initialProductData) return;

    const hasAnyContent =
      formData.name.trim().length > 0 ||
      formData.websiteUrl.trim().length > 0 ||
      formData.tagline.trim().length > 0 ||
      formData.overviewPitch.trim().length > 0 ||
      Boolean(thumbnailAvif);

    if (hasAnyContent) {
      try {
        const draft = {
          formData,
          thumbnailAvif,
          galleryAvif,
          faqs,
          pricingTiers,
          features,
          autofillUrl,
          launchTier,
          isAuthorizedConfirmed,
        };
        localStorage.setItem("tlf_submit_draft", secretFreeJson(draft));
      } catch {}
    } else {
      try {
        localStorage.removeItem("tlf_submit_draft");
        localStorage.removeItem("tlf_pending_submission");
      } catch {}
    }
  }, [formData, thumbnailAvif, galleryAvif, faqs, pricingTiers, features, autofillUrl, launchTier, isAuthorizedConfirmed, isEmbeddedMode, editParam, submitted, draftLoaded, initialProductData]);

  // 3. Post-Auth Auto-Submission Execution (?auto_submit=1)
  useEffect(() => {
    if (autoSubmitParam !== "1" || isEmbeddedMode || editParam || submitted || autoSubmittedRef.current) return;

    let cancelled = false;
    (async () => {
      setIsAutoSubmitting(true);
      setAutoSubmitStage("restoring");
      try {
        // Read draft
        let draft: any = null;
        try {
          const raw = localStorage.getItem("tlf_pending_submission") || localStorage.getItem("tlf_submit_draft");
          if (raw) draft = JSON.parse(raw);
        } catch {}

        const activeForm = draft?.formData || formData;
        if (!activeForm || !activeForm.name) {
          // No draft to resume — bail without burning the retry flag so a
          // late-arriving draft restore effect can trigger us again.
          setIsAutoSubmitting(false);
          return;
        }

        // Commit to the attempt now that we have real data to submit.
        autoSubmittedRef.current = true;
        try { localStorage.removeItem("tlf_pending_submission"); } catch {}

        setAutoSubmitStage("authenticating");
        // Hydrate and confirm user session
        let sess = getStoredSession();
        if (!sess) {
          const meRes = await fetch("/api/me", { cache: "no-store" });
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData?.session) {
              sess = meData.session;
              saveSession(meData.session);
            }
          }
        }

        if (!sess || cancelled) {
          setIsAutoSubmitting(false);
          return;
        }
        setAutoSubmitStage("creating");

        const categorySlug = (activeForm.category || "").trim() || undefined;

        const activeFeatures = draft?.features || features;
        const activeTiers = draft?.pricingTiers || pricingTiers;
        const activeFaqs = draft?.faqs || faqs;
        const activeThumbnail = draft?.thumbnailAvif || thumbnailAvif;
        const activeGallery = draft?.galleryAvif || galleryAvif;
        
        const parsedTags = parseTags(activeForm.tags);
        const parsedVideoUrl = normalizeVideoUrl(activeForm.videoUrl) || undefined;

        const details = {
          overviewPitch: activeForm.overviewPitch,
          features: activeFeatures.filter((f: string) => f.trim().length > 0),
          pricingTiers: activeTiers.filter((t: any) => t.name?.trim() || t.price?.trim() || t.specs?.trim()),
          freePlan: activeForm.freePlan,
          proPlan: activeForm.proPlan,
          enterprisePlan: activeForm.enterprisePlan,
          techStack: activeForm.techStack,
          infraHosting: activeForm.infraHosting,
          apiUrl: activeForm.apiUrl,
          securityStandards: activeForm.securityStandards,
          targetAudience: activeForm.targetAudience,
          originStory: activeForm.originStory,
          makerThesis: activeForm.makerThesis,
          latestVersion: activeForm.latestVersion,
          latestChangelog: activeForm.latestChangelog,
          roadmapQ3: activeForm.roadmapQ3,
          roadmapQ4: activeForm.roadmapQ4,
          pricingPartner: activeForm.pricingPartner,
          revenue: activeForm.revenue,
                    faqs: activeFaqs.filter((f: any) => f.q?.trim() || f.a?.trim()),
          supportEmail: activeForm.supportEmail,
          githubUrl: activeForm.githubUrl,
          videoUrl: parsedVideoUrl,
          tags: parsedTags,
          launchTier: draft?.launchTier ?? launchTier,
        };

        const subRes = await createSubmission({
          name: activeForm.name || "Untitled product",
          tagline: activeForm.tagline || "",
          websiteUrl: activeForm.websiteUrl || "",
          videoUrl: parsedVideoUrl,
          tags: parsedTags,
          description: activeForm.overviewPitch,
          categorySlug,
          makerName: activeForm.makerName || sess.name || "Unknown maker",
          makerHandle: activeForm.makerHandle || sess.handle || `@user`,
          logoUrl: activeThumbnail || undefined,
          screenshots: activeGallery.filter(Boolean),
          details,
        });

        if (!subRes.success) {
          throw new Error(subRes.error);
        }
        const sub = subRes.submission;

        if (activeForm.apiKey) {
          try {
            await savePaymentApiKey({
              provider: activeForm.pricingPartner || "stripe",
              apiKey: activeForm.apiKey,
            });
          } catch {}
        }

        try {
          localStorage.removeItem("tlf_pending_submission");
          localStorage.removeItem("tlf_submit_draft");
        } catch {}

        // Paid launch tier — kick off Dodo checkout BEFORE showing success.
        const restoredTier = (draft?.launchTier ?? launchTier) as 0 | 5 | 10;
        if (restoredTier === 5 || restoredTier === 10) {
          setAutoSubmitStage("redirecting_payment");
          try {
            const res = await fetch("/api/checkout/dodo", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                submissionId: sub.id,
                tier: restoredTier,
                returnTo: "submit",
              }),
            });
            const dodoData = await res.json();
            if (dodoData.checkoutUrl) {
              window.location.href = dodoData.checkoutUrl;
              return;
            }
          } catch (e) {
            console.warn("[Submit] Paid auto-submit checkout init failed:", e);
          }
          // No checkout → unpaid: the launch is held as a draft, not queued.
          setAutoSubmitStage("done");
          goToProfile("unpaid");
          return;
        }

        setAutoSubmitStage("done");
        setQueuedSubmission({
          id: sub.id,
          scheduledFor: sub.scheduledFor.toString(),
          launchTier: restoredTier,
          productName: sub.name,
        });
        setSubmitted(true);
        goToProfile("queued", sub.id);
      } catch (err) {
        console.error("[auto_submit] failed", err);
        setAutoSubmitStage("done");
      } finally {
        if (!cancelled) setIsAutoSubmitting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmitParam, isEmbeddedMode, editParam, submitted]);

  // 4. Auto-save draft (?auto_save_draft=1)
  useEffect(() => {
    if (autoSaveDraftParam !== "1" || isEmbeddedMode || editParam || submitted || autoSavedDraftRef.current) return;

    let cancelled = false;
    (async () => {
      setIsSavingDraft(true);
      try {
        let draft: any = null;
        try {
          const raw = localStorage.getItem("tlf_submit_draft") || localStorage.getItem("tlf_pending_submission");
          if (raw) draft = JSON.parse(raw);
        } catch {}

        const activeForm = draft?.formData || formData;
        if (!activeForm || !activeForm.name) {
          setIsSavingDraft(false);
          return;
        }

        autoSavedDraftRef.current = true;

        let sess = getStoredSession();
        if (!sess) {
          const meRes = await fetch("/api/me", { cache: "no-store" });
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData?.session) {
              sess = meData.session;
              saveSession(meData.session);
            }
          }
        }

        if (!sess || cancelled) {
          setIsSavingDraft(false);
          return;
        }

        const activeFeatures = draft?.features || features;
        const activeTiers = draft?.pricingTiers || pricingTiers;
        const activeFaqs = draft?.faqs || faqs;
        const activeThumbnail = draft?.thumbnailAvif || thumbnailAvif;
        const activeGallery = draft?.galleryAvif || galleryAvif;
        const activeTier = (draft?.launchTier ?? launchTier) as 0 | 5 | 10;

        const parsedDraftTags = parseTags(activeForm.tags);
        const parsedDraftVideoUrl = normalizeVideoUrl(activeForm.videoUrl) || undefined;

        const details = {
          overviewPitch: activeForm.overviewPitch,
          features: activeFeatures.filter((f: string) => f.trim().length > 0),
          pricingTiers: activeTiers.filter((t: any) => t.name?.trim() || t.price?.trim() || t.specs?.trim()),
          freePlan: activeForm.freePlan,
          proPlan: activeForm.proPlan,
          enterprisePlan: activeForm.enterprisePlan,
          techStack: activeForm.techStack,
          infraHosting: activeForm.infraHosting,
          apiUrl: activeForm.apiUrl,
          securityStandards: activeForm.securityStandards,
          targetAudience: activeForm.targetAudience,
          originStory: activeForm.originStory,
          makerThesis: activeForm.makerThesis,
          latestVersion: activeForm.latestVersion,
          latestChangelog: activeForm.latestChangelog,
          roadmapQ3: activeForm.roadmapQ3,
          roadmapQ4: activeForm.roadmapQ4,
          pricingPartner: activeForm.pricingPartner,
          revenue: activeForm.revenue,
                    faqs: activeFaqs.filter((f: any) => f.q?.trim() || f.a?.trim()),
          supportEmail: activeForm.supportEmail,
          githubUrl: activeForm.githubUrl,
          videoUrl: parsedDraftVideoUrl,
          tags: parsedDraftTags,
          launchTier: activeTier,
        };
        const draftRes = await createSubmission({
          name: activeForm.name || "Untitled draft",
          tagline: activeForm.tagline || "",
          websiteUrl: activeForm.websiteUrl || "",
          videoUrl: parsedDraftVideoUrl,
          tags: parsedDraftTags,
          description: activeForm.overviewPitch,
          categorySlug: (activeForm.category || "").trim() || undefined,
          makerName: activeForm.makerName || sess.name || "Unknown maker",
          makerHandle: activeForm.makerHandle || sess.handle || "@user",
          logoUrl: activeThumbnail || undefined,
          screenshots: activeGallery.filter(Boolean),
          details,
          asDraft: true,
        });
        if (!draftRes.success) {
          console.warn("[auto_save_draft] failed:", draftRes.error);
          return;
        }
        try {
          localStorage.removeItem("tlf_pending_submission");
          localStorage.removeItem("tlf_submit_draft");
        } catch {}
        if (!cancelled) goToProfile("draft");
      } catch (err) {
        console.error("[auto_save_draft] failed", err);
      } finally {
        if (!cancelled) setIsSavingDraft(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSaveDraftParam, isEmbeddedMode, editParam, submitted]);

  React.useEffect(() => {
    if (initialProductData) {
      const pName = initialProductData.name || "Sample Product";
      const pCat = initialProductData.category || "devtools";
      const pSlug = slugify(pName);

      const f1 = initialProductData.feature1 || `Sub-second ${pCat} workflow automation & instant preview branching`;
      const f2 = initialProductData.feature2 || "Native SIMD-accelerated HNSW vector indexing for AI models";
      const f3 = initialProductData.feature3 || "Automated point-in-time recovery with continuous Write-Ahead-Logging";

      const free = initialProductData.freePlan || "$0/mo · 5GB Storage, 1M Vector Queries, Community Support";
      const pro = initialProductData.proPlan || "$29/mo · 100GB Storage, Unlimited Vectors, Priority Edge Routing";
      const ent = initialProductData.enterprisePlan || "$199/mo · Dedicated Compute Cluster, 99.99% SLA, SOC2";

      const q1 = initialProductData.faq1Q || "How does branching differ from standard database read replicas?";
      const a1 = initialProductData.faq1A || "Branches copy metadata instantly using copy-on-write storage, isolated from main branch production data.";
      const q2 = initialProductData.faq2Q || "Can I migrate existing cloud infrastructure without downtime?";
      const a2 = initialProductData.faq2A || "Yes, our continuous CDC proxy replicates write transactions transparently with 0ms downtime.";

      const filledForm = {
        name: pName,
        tagline: initialProductData.tagline || `Autonomous ${pCat} platform built for high-throughput engineering teams`,
        category: pCat,
        makerName: initialProductData.makerName || "Menajul Hoque",
        makerHandle: initialProductData.maker || initialProductData.makerHandle || "@menajulm",
        websiteUrl: initialProductData.websiteUrl || initialProductData.website || `https://${pSlug}.com`,
        videoUrl: normalizeVideoUrl(initialProductData.videoUrl),
        githubUrl: initialProductData.githubUrl || "",
        revenue: initialProductData.revenue || "$14.2K / mo",
        overviewPitch:
          initialProductData.overviewPitch ||
          initialProductData.description ||
          `${pName} is an advanced ${pCat} platform engineered for real-time vector search, multi-region instant deployment, and auto-scaling compute workloads.`,
        feature1: f1,
        feature2: f2,
        feature3: f3,
        targetAudience:
          initialProductData.targetAudience ||
          "Indie hackers, AI SaaS founders, Next.js developers, and high-throughput engineering teams.",
        freePlan: free,
        proPlan: pro,
        enterprisePlan: ent,
        techStack: initialProductData.techStack || "Rust, Next.js 16, Neon Postgres, Tailwind CSS v4, Vercel Edge",
        infraHosting: initialProductData.infraHosting || "Distributed AWS & Vercel Edge Mesh (35 Global Points of Presence)",
        apiUrl: initialProductData.apiUrl || "",
        securityStandards: initialProductData.securityStandards || "SOC2 Type II, Passkey Authentication, End-to-End Encryption",
        originStory:
          initialProductData.originStory ||
          `Built out of sheer frustration with traditional ${pCat} tooling. We wanted instant staging environments per git branch without burning $500/month.`,
        makerThesis:
          initialProductData.makerThesis ||
          "Developer tooling should be instantaneous, invisible, and deterministic. If a deployment takes longer than a git checkout, the tool has failed.",
        latestVersion: initialProductData.latestVersion || "v2.4.0 — High-Performance Edge Engine",
        latestChangelog:
          initialProductData.latestChangelog ||
          "Reduced query response latency from 14ms to 1.8ms using Rust AVX-512 routines and global edge caching.",
        roadmapQ3: initialProductData.roadmapQ3 || "Global Read-Replicas in Tokyo, Frankfurt, and São Paulo",
        roadmapQ4: initialProductData.roadmapQ4 || "Native LLM Function Calling & Automatic Embeddings Pipeline",
        pricingPartner: initialProductData.pricingPartner || "stripe",
        apiKey: "",
        revenueVerified: Boolean(initialProductData.revenueVerified || initialProductData.revenue),
        tags: formatTagsToString(initialProductData.tags),
        faq1Q: q1,
        faq1A: a1,
        faq2Q: q2,
        faq2A: a2,
        supportEmail: initialProductData.supportEmail || `support@${pSlug}.com`,
      };

      setFormData(filledForm);
      setFeatures([f1, f2, f3]);
      setPricingTiers([
        { name: "Free", price: "$0/mo", specs: free },
        { name: "Pro", price: "$29/mo", specs: pro },
        { name: "Enterprise", price: "$199/mo", specs: ent },
      ]);
      setFaqs([
        { q: q1, a: a1 },
        { q: q2, a: a2 },
      ]);

      if (initialProductData.thumbnailAvif) {
        setThumbnailAvif(initialProductData.thumbnailAvif);
      }
    }
  }, [initialProductData]);

  // Load existing submission/product data when /submit?edit=<id> is present.
  useEffect(() => {
    if (!editParam || isEmbeddedMode) return;
    let cancelled = false;
    (async () => {
      try {
        const payload = await getEditablePayload(editParam);
        if (cancelled || !payload) return;
        setEditTarget(payload);
        const dt = (payload.details || {}) as Record<string, any>;
        const rawTags = (payload.tags && payload.tags.length > 0) ? payload.tags : (dt.tags || []);
        const rawVideo = payload.videoUrl || dt.videoUrl || "";

        setFormData((prev) => ({
          ...prev,
          name: payload.name,
          tagline: payload.tagline,
          websiteUrl: payload.websiteUrl,
          category: payload.categorySlug || prev.category,
          makerName: payload.makerName || prev.makerName,
          makerHandle: payload.makerHandle || prev.makerHandle,
          videoUrl: normalizeVideoUrl(rawVideo),
          tags: formatTagsToString(rawTags),
          overviewPitch: dt.overviewPitch || payload.description || prev.overviewPitch,
          freePlan: dt.freePlan || prev.freePlan,
          proPlan: dt.proPlan || prev.proPlan,
          enterprisePlan: dt.enterprisePlan || prev.enterprisePlan,
          techStack: dt.techStack || prev.techStack,
          infraHosting: dt.infraHosting || prev.infraHosting,
          apiUrl: dt.apiUrl || prev.apiUrl,
          securityStandards: dt.securityStandards || prev.securityStandards,
          targetAudience: dt.targetAudience || prev.targetAudience,
          originStory: dt.originStory || prev.originStory,
          makerThesis: dt.makerThesis || prev.makerThesis,
          latestVersion: dt.latestVersion || prev.latestVersion,
          latestChangelog: dt.latestChangelog || prev.latestChangelog,
          roadmapQ3: dt.roadmapQ3 || prev.roadmapQ3,
          roadmapQ4: dt.roadmapQ4 || prev.roadmapQ4,
          pricingPartner: dt.pricingPartner || prev.pricingPartner,
          revenue: dt.revenue || prev.revenue,
          apiKey: prev.apiKey,
          supportEmail: dt.supportEmail || prev.supportEmail,
          githubUrl: dt.githubUrl || prev.githubUrl,
        }));
        if (payload.logoUrl) setThumbnailAvif(payload.logoUrl);
        if (payload.screenshots && payload.screenshots.length > 0) {
          setGalleryAvif(payload.screenshots);
        }
        if (Array.isArray(dt.features) && dt.features.length > 0) {
          setFeatures(dt.features);
        }
        if (Array.isArray(dt.pricingTiers) && dt.pricingTiers.length > 0) {
          setPricingTiers(dt.pricingTiers);
        }
        if (Array.isArray(dt.faqs) && dt.faqs.length > 0) {
          setFaqs(dt.faqs);
        }
        if (dt.launchTier === 5 || dt.launchTier === 10 || dt.launchTier === 0) {
          setLaunchTier(dt.launchTier);
        }
      } catch (err) {
        console.error("[submit:edit] load failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editParam, isEmbeddedMode]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsConvertingAvif(true);
    try {
      const res = await convertImageFileToAvifDataUrl(file);
      setThumbnailAvif(res.dataUrl);
      setAvifMeta({ sizeKb: res.sizeKb, format: res.format });
    } catch (err) {
      console.error("AVIF conversion error:", err);
    } finally {
      setIsConvertingAvif(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsConvertingGallery(true);
    try {
      const newAvifs: string[] = [];
      for (let i = 0; i < files.length; i++) {
        if (galleryAvif.length + newAvifs.length >= 4) break;
        const res = await convertImageFileToAvifDataUrl(files[i], 1200, 0.88);
        newAvifs.push(res.dataUrl);
      }
      setGalleryAvif((prev) => [...prev, ...newAvifs]);
    } catch (err) {
      console.error("Gallery AVIF error:", err);
    } finally {
      setIsConvertingGallery(false);
    }
  };

  const removeGalleryImage = (index: number) => {
    setGalleryAvif((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCaptureScreenshot = async () => {
    const url = formData.websiteUrl?.trim();
    if (!url) return;
    if (galleryAvif.length >= 4) return;

    setIsCapturingScreenshot(true);
    setSnapshotFailed(false);
    try {
      const snapshot = await captureHomepage(url);
      setGalleryAvif((prev) => (prev.length >= 4 ? prev : [...prev, snapshot]));
    } catch (err) {
      console.error("Screenshot capture error:", err);
      setSnapshotFailed(true);
    } finally {
      setIsCapturingScreenshot(false);
    }
  };

  // Vertical Step Progress Calculator
  const [skippedSteps, setSkippedSteps] = useState<Set<number>>(new Set());

  const getStepStatus = (step: number): boolean => {
    if (skippedSteps.has(step)) return true;
    if (step === 1) {
      return (
        !!formData.name &&
        !!formData.tagline &&
        !!formData.category &&
        !!formData.makerName &&
        thumbnailAvif.length > 0 &&
        galleryAvif.length > 0
      );
    }
    if (step === 2) {
      const hasFeature = features.some((f) => !!f && f.trim().length > 0);
      const hasTier = pricingTiers.some((t) => !!(t.price?.trim()) || !!(t.specs?.trim()));
      return !!formData.overviewPitch && hasFeature && !!formData.targetAudience && hasTier;
    }
    if (step === 3) {
      return !!(
        formData.techStack ||
        formData.infraHosting ||
        formData.githubUrl ||
        formData.apiUrl ||
        formData.securityStandards
      );
    }
    if (step === 4) return !!(formData.originStory || formData.makerThesis);
    if (step === 5) return !!(formData.latestVersion || formData.latestChangelog);
    if (step === 6) {
      // Revenue SDK is optional. It only counts as complete when the user has
      // explicitly enabled the SDK toggle or explicitly skipped this step
      // (handled by the skippedSteps short-circuit at the top of this function).
      // Autofilled pricingPartner / revenue values MUST NOT flip this step to
      // complete on their own — the user has to make a deliberate choice.
      return enableRevenueSdk;
    }
    if (step === 7) return faqs.length > 0 && !!(faqs[0].q && faqs[0].a);
    return false;
  };

  const isStepSkipped = (step: number) => skippedSteps.has(step);

  const handleSkipStep = (currentStep: number, nextSectionId: string) => {
    setSkippedSteps((prev) => new Set(prev).add(currentStep));
    const el = document.getElementById(nextSectionId);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const TOTAL_STEPS = VISIBLE_STEPS.length;
  const completedSteps = VISIBLE_STEPS.filter(getStepStatus).length;
  const progressPercent = Math.round((completedSteps / TOTAL_STEPS) * 100);

  // Per-section granular progress: what fraction of each step's fields are filled.
  const s = (v: string | undefined | null) => !!(v && v.trim().length > 0);
  const stepFieldProgress = (step: number): { filled: number; total: number } => {
    if (skippedSteps.has(step)) return { filled: 0, total: 0 };
    switch (step) {
      case 1: {
        const fields = [
          s(formData.name),
          s(formData.tagline),
          s(formData.category),
          s(formData.makerName),
          thumbnailAvif.length > 0,
          galleryAvif.length > 0,
        ];
        return { filled: fields.filter(Boolean).length, total: fields.length };
      }
      case 2: {
        const anyFeature = features.some((f) => s(f));
        const anyTier = pricingTiers.some((t) => s(t.price) || s(t.specs));
        const fields = [s(formData.overviewPitch), anyFeature, s(formData.targetAudience), anyTier];
        return { filled: fields.filter(Boolean).length, total: fields.length };
      }
      case 3: {
        const hasAny =
          s(formData.techStack) ||
          s(formData.infraHosting) ||
          s(formData.githubUrl) ||
          s(formData.apiUrl) ||
          s(formData.securityStandards);
        return { filled: hasAny ? 1 : 0, total: 1 };
      }
      case 4: {
        const fields = [s(formData.originStory), s(formData.makerThesis)];
        return { filled: fields.filter(Boolean).length, total: fields.length };
      }
      case 5: {
        const fields = [s(formData.latestVersion), s(formData.latestChangelog), s(formData.roadmapQ3), s(formData.roadmapQ4)];
        return { filled: fields.filter(Boolean).length, total: fields.length };
      }
      case 6: {
        // Same rule as getStepStatus: only the explicit SDK toggle counts as
        // "done". Autofilled values are UI defaults, not user commitments.
        return { filled: enableRevenueSdk ? 1 : 0, total: 1 };
      }
      case 7: {
        const anyFaq = faqs.some((f) => s(f.q) && s(f.a));
        const fields = [anyFaq, s(formData.supportEmail)];
        return { filled: fields.filter(Boolean).length, total: fields.length };
      }
      default:
        return { filled: 0, total: 0 };
    }
  };

  const [autofillError, setAutofillError] = useState<string>("");
  const [autofillMeta, setAutofillMeta] = useState<{ pagesCrawled: number; githubStars: number | null; keptCount: number } | null>(null);
  // What the last autofill wrote, so its values can be told apart from typed ones.
  const autofillBaselineRef = React.useRef(emptyAutofillBaseline());
  // The form as of the latest render. Autofill takes up to a minute and people can
  // keep typing meanwhile, so the merge reads this rather than the submit-time values.
  const latestFormRef = React.useRef({ formData, features, pricingTiers, faqs });
  useEffect(() => {
    latestFormRef.current = { formData, features, pricingTiers, faqs };
  }, [formData, features, pricingTiers, faqs]);
  // The logo and snapshot autofill added. Only these may be replaced by a later run.
  const autoLogoRef = React.useRef("");
  const autoSnapshotRef = React.useRef("");
  const latestImagesRef = React.useRef({ logo: thumbnailAvif, gallery: galleryAvif });
  useEffect(() => {
    latestImagesRef.current = { logo: thumbnailAvif, gallery: galleryAvif };
  }, [thumbnailAvif, galleryAvif]);
  // Goes up on every autofill and on reset, so slow images from an older run are dropped.
  const autofillRunRef = React.useRef(0);

  const canSetLogo = (run: number) => {
    const { logo } = latestImagesRef.current;
    return autofillRunRef.current === run && (!logo || logo === autoLogoRef.current);
  };
  const canSetSnapshot = (run: number) => {
    const { gallery } = latestImagesRef.current;
    return autofillRunRef.current === run && (gallery.length === 0 || gallery.includes(autoSnapshotRef.current));
  };

  const fillLogo = async (run: number, candidates: string[]) => {
    if (candidates.length === 0 || !canSetLogo(run)) return;
    setIsConvertingAvif(true);
    try {
      const logo = await loadLogo(candidates);
      if (!logo || !canSetLogo(run)) return;
      autoLogoRef.current = logo.dataUrl;
      setThumbnailAvif(logo.dataUrl);
      setAvifMeta({ sizeKb: logo.sizeKb, format: logo.format });
    } finally {
      if (autofillRunRef.current === run) setIsConvertingAvif(false);
    }
  };

  const fillSnapshot = async (run: number, capture: Promise<string | null> | null, fallbacks: string[]) => {
    if (!canSetSnapshot(run)) return;
    setIsCapturingScreenshot(true);
    try {
      const snapshot = (await capture) ?? (await loadFirstImage(fallbacks));
      if (!canSetSnapshot(run)) return;
      if (!snapshot) {
        setSnapshotFailed(true);
        return;
      }
      const previous = autoSnapshotRef.current;
      autoSnapshotRef.current = snapshot;
      setGalleryAvif((prev) => placeSnapshot(prev, snapshot, previous));
    } finally {
      if (autofillRunRef.current === run) setIsCapturingScreenshot(false);
    }
  };
  const [clearArmed, setClearArmed] = useState(false);
  const clearArmTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Wipe all in-memory + persisted submit state. Called when clicking "Clear Form",
  // after a successful submission, and by the "Submit Another Product" button.
  const resetSubmitFormState = React.useCallback(() => {
    setFormData(EMPTY_PROFILE);
    setThumbnailAvif("");
    setAvifMeta(null);
    setGalleryAvif([]);
    setFeatures(["", "", ""]);
    setPricingTiers([
      { name: "Free", price: "", specs: "" },
      { name: "Pro", price: "", specs: "" },
      { name: "Enterprise", price: "", specs: "" },
    ]);
    setFaqs([{ q: "", a: "" }]);
    setAutofillUrl("");
    setAutofillError("");
    setAutofillMeta(null);
    autofillBaselineRef.current = emptyAutofillBaseline();
    autofillRunRef.current += 1;
    autoLogoRef.current = "";
    autoSnapshotRef.current = "";
    setIsConvertingAvif(false);
    setIsCapturingScreenshot(false);
    setSnapshotFailed(false);
    setManualEntry(false);
    setEnableRevenueSdk(false);
    setSdkLog("");
    setLaunchTier(10);
    setIsAuthorizedConfirmed(false);
    setSkippedSteps(new Set());
    try {
      localStorage.removeItem("tlf_pending_submission");
      localStorage.removeItem("tlf_submit_draft");
    } catch {}
    try {
      window.history.replaceState({}, "", "/submit");
    } catch {}
  }, []);

  const handleClearForm = () => {
    if (!clearArmed) {
      setClearArmed(true);
      if (clearArmTimer.current) clearTimeout(clearArmTimer.current);
      clearArmTimer.current = setTimeout(() => setClearArmed(false), 3000);
      return;
    }
    if (clearArmTimer.current) clearTimeout(clearArmTimer.current);
    setClearArmed(false);
    resetSubmitFormState();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // AI Autofill Handler — real crawler + GPT-4o-mini extraction
  const handleAiAutofill = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeProductUrl(autofillUrl);
    if (!url) {
      setAutofillError("Enter a link like yourproduct.com or github.com/you/repo.");
      return;
    }
    setAutofillUrl(url);
    setAutofillError("");
    setAutofillMeta(null);
    setIsExtracting(true);
    setSnapshotFailed(false);

    // The snapshot is the slowest part, so it starts now and runs beside the draft.
    // A repo link has no homepage yet; that one starts once the draft finds it.
    const run = (autofillRunRef.current += 1);
    const isRepoLink = /^https?:\/\/(www\.)?github\.com\//i.test(url);
    const capture = isRepoLink || !canSetSnapshot(run) ? null : captureHomepage(url).catch(() => null);

    try {
      // Fire the AI extractor and the deterministic architecture probe in parallel.
      // The architecture endpoint runs a real crawl (no AI) — HTTP headers, TLS/HSTS/CSP,
      // security.txt, robots, sitemap, manifest, /openapi.json, /graphql, /api, /docs,
      // /health, plus the full fingerprint from the HTML — and gives us verified values
      // for the Architecture section that override the AI's inferences.
      const [aiRes, archRes] = await Promise.all([
        fetch("/api/autofill", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        }),
        fetch("/api/architecture", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        }).catch(() => null),
      ]);
      const json = await aiRes.json().catch(() => null);
      if (!aiRes.ok || !json?.ok) {
        throw new AutofillNotice(json?.error || AUTOFILL_MANUAL_NOTICE);
      }
      const d = json.data as {
        name: string; tagline: string; category: string; makerName: string; makerHandle: string;
        websiteUrl: string; githubUrl: string; revenue: string; overviewPitch: string;
        features: string[]; targetAudience: string;
        pricingTiers: { name: string; price: string; specs: string }[];
        techStack: string; infraHosting: string; apiUrl: string; securityStandards: string;
        originStory: string; makerThesis: string; latestVersion: string; latestChangelog: string;
        roadmapQ3: string; roadmapQ4: string; pricingPartner: string;
        faqs: { q: string; a: string }[]; supportEmail: string;
        tags?: string;
        videoUrl?: string;
        logoCandidates?: string[];
        snapshotFallbacks?: string[];
      };

      // Merge the deterministic architecture output over the AI's version for the four
      // Architecture & Technical Specs fields. Where the probe found something concrete,
      // that value wins; where it didn't, the AI's grounded inference stays.
      let arch: {
        techStack?: string;
        infraHosting?: string;
        apiUrl?: string;
        securityStandards?: string;
      } = {};
      if (archRes && archRes.ok) {
        try {
          const aj = await archRes.json();
          if (aj?.ok && aj.data?.form) {
            arch = {
              techStack: joinNonEmpty(aj.data.form.techStack, d.techStack),
              infraHosting: joinNonEmpty(aj.data.form.infraHosting, d.infraHosting),
              apiUrl: aj.data.form.apiUrl || d.apiUrl,
              securityStandards: joinNonEmpty(aj.data.form.securityStandards, d.securityStandards),
            };
          }
        } catch {
          // architecture probe failed silently — fall back to AI values
        }
      }

      const latest = latestFormRef.current;
      const merged = mergeAutofill({
        current: {
          fields: latest.formData as unknown as Record<string, unknown>,
          features: latest.features,
          tiers: latest.pricingTiers,
          faqs: latest.faqs,
        },
        found: {
          fields: {
            name: d.name,
            tagline: d.tagline,
            category: d.category,
            makerName: d.makerName,
            makerHandle: d.makerHandle,
            websiteUrl: d.websiteUrl || url,
            videoUrl: normalizeVideoUrl(d.videoUrl || (editTarget?.videoUrl as string) || ""),
            githubUrl: d.githubUrl,
            revenue: d.revenue,
            overviewPitch: d.overviewPitch,
            targetAudience: d.targetAudience,
            techStack: arch.techStack || d.techStack,
            infraHosting: arch.infraHosting || d.infraHosting,
            apiUrl: arch.apiUrl || d.apiUrl,
            securityStandards: arch.securityStandards || d.securityStandards,
            tags: d.tags ? formatTagsToString(d.tags) : "",
            originStory: d.originStory,
            makerThesis: d.makerThesis,
            latestVersion: d.latestVersion,
            latestChangelog: d.latestChangelog,
            roadmapQ3: d.roadmapQ3,
            roadmapQ4: d.roadmapQ4,
            pricingPartner: d.pricingPartner,
            supportEmail: d.supportEmail,
          },
          features: Array.isArray(d?.features) ? d.features : [],
          tiers: (Array.isArray(d?.pricingTiers) ? d.pricingTiers : []).map((t) => ({
            name: t?.name ?? "",
            price: t?.price ?? "",
            specs: t?.specs ?? "",
          })),
          faqs: (Array.isArray(d?.faqs) ? d.faqs : []).map((f) => ({ q: f?.q ?? "", a: f?.a ?? "" })),
        },
        baseline: autofillBaselineRef.current,
      });
      autofillBaselineRef.current = merged.baseline;

      const planText = (tier?: { price: string; specs: string }) =>
        tier ? [tier.price, tier.specs].filter(Boolean).join(" · ") : "";
      setFormData((prev) => ({
        ...prev,
        ...merged.fields,
        feature1: merged.features[0] ?? "",
        feature2: merged.features[1] ?? "",
        feature3: merged.features[2] ?? "",
        freePlan: planText(merged.tiers[0]),
        proPlan: planText(merged.tiers[1]),
        enterprisePlan: planText(merged.tiers[2]),
        faq1Q: merged.faqs[0]?.q ?? "",
        faq1A: merged.faqs[0]?.a ?? "",
        faq2Q: merged.faqs[1]?.q ?? "",
        faq2A: merged.faqs[1]?.a ?? "",
      }));

      setFeatures(merged.features);
      setPricingTiers(merged.tiers);
      setFaqs(merged.faqs);
      setAutofillMeta(json.meta ? { ...json.meta, keptCount: merged.keptCount } : null);
      setManualEntry(true);
      window.scrollTo({ top: 0 });

      // The images finish in their own time; the draft is already open for review.
      void fillLogo(run, d.logoCandidates ?? []);
      const homepage = d.websiteUrl && !/^https?:\/\/(www\.)?github\.com\//i.test(d.websiteUrl) ? d.websiteUrl : "";
      void fillSnapshot(
        run,
        capture ?? (homepage && canSetSnapshot(run) ? captureHomepage(homepage).catch(() => null) : null),
        d.snapshotFallbacks ?? [],
      );
    } catch (err) {
      // Only messages our API chose to show; network / parse errors get the generic note.
      setAutofillError(err instanceof AutofillNotice ? err.message : AUTOFILL_MANUAL_NOTICE);
      // Don't strand them: open the form with the link they already gave us.
      const urlField = isRepoLink ? "githubUrl" : "websiteUrl";
      setFormData((prev) => {
        if (prev[urlField]) return prev;
        // Our prefill, not their typing: a retry with a corrected link may replace it.
        autofillBaselineRef.current.fields[urlField] = url;
        return { ...prev, [urlField]: url };
      });
      if (capture) void fillSnapshot(run, capture, []);
      setManualEntry(true);
      window.scrollTo({ top: 0 });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleInputChange = (
    field: keyof typeof formData,
    value: string | boolean
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleFeatureChange = (index: number, value: string) => {
    setFeatures((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  const handleSaveDraft = async () => {
    if (isSavingDraft || isSubmitting) return;
    // If not signed in, save locally + redirect to sign-in like handleSubmit does.
    let sess = getStoredSession();
    if (!sess) {
      try {
        const meRes = await fetch("/api/me", { cache: "no-store" });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.session) {
            sess = meData.session;
            saveSession(meData.session);
          }
        }
      } catch {}
    }
    if (!sess) {
      const pendingSubmission = {
        formData,
        thumbnailAvif,
        galleryAvif,
        faqs,
        pricingTiers,
        features,
        autofillUrl,
        launchTier,
        isAuthorizedConfirmed,
      };
      try {
        localStorage.setItem("tlf_pending_submission", secretFreeJson(pendingSubmission));
        localStorage.setItem("tlf_submit_draft", secretFreeJson(pendingSubmission));
      } catch {}
      window.location.assign(`/handler/sign-in?after_auth_return_to=${encodeURIComponent("/submit?auto_save_draft=1")}`);
      return;
    }
    setIsSavingDraft(true);
    try {
      const parsedTags = parseTags(formData.tags);
      const parsedVideoUrl = normalizeVideoUrl(formData.videoUrl) || undefined;

      const details = {
        overviewPitch: formData.overviewPitch,
        features: features.filter((f) => f.trim().length > 0),
        pricingTiers: pricingTiers.filter((t) => t.name.trim() || t.price.trim() || t.specs.trim()),
        freePlan: formData.freePlan,
        proPlan: formData.proPlan,
        enterprisePlan: formData.enterprisePlan,
        techStack: formData.techStack,
        infraHosting: formData.infraHosting,
        apiUrl: formData.apiUrl,
        securityStandards: formData.securityStandards,
        targetAudience: formData.targetAudience,
        originStory: formData.originStory,
        makerThesis: formData.makerThesis,
        latestVersion: formData.latestVersion,
        latestChangelog: formData.latestChangelog,
        roadmapQ3: formData.roadmapQ3,
        roadmapQ4: formData.roadmapQ4,
        pricingPartner: formData.pricingPartner,
        revenue: formData.revenue,
                faqs: faqs.filter((f) => f.q.trim() || f.a.trim()),
        supportEmail: formData.supportEmail,
        githubUrl: formData.githubUrl,
        videoUrl: parsedVideoUrl,
        tags: parsedTags,
        launchTier,
      };
      const draftRes = await createSubmission({
        name: formData.name || "Untitled draft",
        tagline: formData.tagline || "",
        websiteUrl: formData.websiteUrl || "",
        videoUrl: parsedVideoUrl,
        tags: parsedTags,
        description: formData.overviewPitch,
        categorySlug: (formData.category || "").trim() || undefined,
        makerName: formData.makerName || sess.name || "Unknown maker",
        makerHandle: formData.makerHandle || sess.handle || "@user",
        logoUrl: thumbnailAvif || undefined,
        screenshots: galleryAvif.filter(Boolean),
        details,
        asDraft: true,
      });
      if (!draftRes.success) {
        throw new Error(draftRes.error);
      }
      try {
        localStorage.removeItem("tlf_submit_draft");
      } catch {}
      goToProfile("draft");
    } catch (err) {
      console.error("[save-draft] failed", err);
      alert(err instanceof Error && err.message ? err.message : "Could not save draft — please try again.");
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Triggered by the "Update Draft" button when editing an existing draft.
  // Flags the intent and calls the normal submit pipeline, which reads the
  // flag in its edit-mode branch and passes { keepAsDraft: true } to
  // updateMySubmission — the row's status stays "DRAFT" instead of being
  // promoted to "SCHEDULED".
  const handleUpdateDraft = (e: React.MouseEvent | React.FormEvent) => {
    keepAsDraftIntentRef.current = true;
    setIsUpdatingDraft(true);
    handleSubmit(e as React.FormEvent);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    if (directoryAccess && !isEmbeddedMode) {
      try { sessionStorage.setItem("tlf_directory_count", String(directoryCount)); } catch {}
    }

    const parsedTags = parseTags(formData.tags);
    const parsedVideoUrl = normalizeVideoUrl(formData.videoUrl);

    if (onSaveProduct) {
      const updatedProductData = {
        ...formData,
        videoUrl: parsedVideoUrl || "",
        tags: parsedTags,
        thumbnailAvif,
        galleryAvif,
        faqs,
        pricingTiers,
        features,
        description: formData.overviewPitch,
      };
      onSaveProduct(updatedProductData);
      setSubmitted(true);
      return;
    }

    let sess = getStoredSession();
    if (!sess) {
      try {
        const meRes = await fetch("/api/me", { cache: "no-store" });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.session) {
            sess = meData.session;
            saveSession(meData.session);
          }
        }
      } catch {}
    }

    // IF NOT LOGGED IN: Preserve all details and navigate immediately to sign-in
    if (!sess) {
      const pendingSubmission = {
        formData,
        thumbnailAvif,
        galleryAvif,
        faqs,
        pricingTiers,
        features,
        autofillUrl,
        launchTier,
        isAuthorizedConfirmed,
      };
      try {
        localStorage.setItem("tlf_pending_submission", secretFreeJson(pendingSubmission));
        localStorage.setItem("tlf_submit_draft", secretFreeJson(pendingSubmission));
      } catch {}
      window.location.assign(`/handler/sign-in?after_auth_return_to=${encodeURIComponent("/submit?auto_submit=1")}`);
      return;
    }

    if (formData.name && formData.name.length > 120) {
      alert(`Product Name is too long (${formData.name.length} characters). It exceeds the limit by ${formData.name.length - 120} characters. Maximum allowed is 120.`);
      return;
    }

    if (formData.tagline && formData.tagline.length > 250) {
      alert(`Tagline is too long (${formData.tagline.length} characters). It exceeds the limit by ${formData.tagline.length - 250} characters. Maximum allowed is 250.`);
      return;
    }

    if (formData.makerName && formData.makerName.length > 80) {
      alert(`Maker Name is too long (${formData.makerName.length} characters). It exceeds the limit by ${formData.makerName.length - 80} characters. Maximum allowed is 80.`);
      return;
    }

    setSubmissionError(null);
    setSubmissionConflict(null);
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const categorySlug = (formData.category || "").trim() || undefined;

    try {
      const details = {
        overviewPitch: formData.overviewPitch,
        features: features.filter((f) => f.trim().length > 0),
        pricingTiers: pricingTiers.filter((t) => t.name.trim() || t.price.trim() || t.specs.trim()),
        freePlan: formData.freePlan,
        proPlan: formData.proPlan,
        enterprisePlan: formData.enterprisePlan,
        techStack: formData.techStack,
        infraHosting: formData.infraHosting,
        apiUrl: formData.apiUrl,
        securityStandards: formData.securityStandards,
        targetAudience: formData.targetAudience,
        originStory: formData.originStory,
        makerThesis: formData.makerThesis,
        latestVersion: formData.latestVersion,
        latestChangelog: formData.latestChangelog,
        roadmapQ3: formData.roadmapQ3,
        roadmapQ4: formData.roadmapQ4,
        pricingPartner: formData.pricingPartner,
        revenue: formData.revenue,
                faqs: faqs.filter((f) => f.q.trim() || f.a.trim()),
        supportEmail: formData.supportEmail,
        githubUrl: formData.githubUrl,
        videoUrl: parsedVideoUrl || undefined,
        tags: parsedTags,
        launchTier,
      };

      // EDIT MODE — /submit?edit=sub:X or ?edit=prod:X
      if (editTarget) {
        const fields = {
          name: formData.name || "Untitled product",
          tagline: formData.tagline || "",
          description: formData.overviewPitch,
          websiteUrl: formData.websiteUrl || "",
          videoUrl: parsedVideoUrl || "",
          tags: parsedTags,
          categorySlug,
          logoUrl: thumbnailAvif || "",
          screenshots: galleryAvif.filter(Boolean),
          details,
        };
        if (editTarget.kind === "submission" && editTarget.submissionId) {
          const keepAsDraft = keepAsDraftIntentRef.current === true;
          const updRes = await updateMySubmission(editTarget.submissionId, fields, { keepAsDraft });
          if (!updRes.success) throw new Error(updRes.error);
          const upd = updRes.submission;
          // "Update Draft" path: save changes, stay on the form, show a flash.
          // Do NOT show the queued success screen — the row is still a draft.
          if (keepAsDraft) {
            keepAsDraftIntentRef.current = false;
            goToProfile("draft");
            return;
          }
          // Unpaid $5 / $10 launch: the server held it as a DRAFT — kick off
          // Dodo checkout. Return from here — the checkout return handler at
          // the top of this file completes the submission.
          if (upd.status === "DRAFT" && (launchTier === 5 || launchTier === 10)) {
            try {
              const res = await fetch("/api/checkout/dodo", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  submissionId: upd.id,
                  tier: launchTier,
                  returnTo: "submit",
                }),
              });
              const dodoData = await res.json();
              if (dodoData.checkoutUrl) {
                window.location.href = dodoData.checkoutUrl;
                return;
              }
            } catch (e) {
              console.warn("[Submit] Draft → checkout initialization failed:", e);
            }
            goToProfile("unpaid");
            return;
          }
          setQueuedSubmission({ id: upd.id, scheduledFor: upd.scheduledFor.toString(), launchTier });
          setSubmitted(true);
          goToProfile("queued", upd.id);
          return;
        } else if (editTarget.kind === "product" && editTarget.productId) {
          const upd = await updateMyProduct(editTarget.productId, fields);
          setUpdatedProductSlug(upd.slug);
          // Live-product edits stay on this page and show the "Product
          // Updated" screen, so close the full-screen syncing overlay —
          // every other success path navigates away instead.
          setIsSubmitting(false);
        }
        setSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const subRes = await createSubmission({
        name: formData.name || "Untitled product",
        tagline: formData.tagline || "",
        websiteUrl: formData.websiteUrl || "",
        videoUrl: parsedVideoUrl || undefined,
        tags: parsedTags,
        description: formData.overviewPitch,
        categorySlug,
        makerName: formData.makerName || sess.name || "Unknown maker",
        makerHandle: formData.makerHandle || sess.handle || `@user`,
        logoUrl: thumbnailAvif || undefined,
        screenshots: galleryAvif.filter(Boolean),
        details,
      });

      if (!subRes.success) {
        if (subRes.error === "UNAUTHENTICATED") {
          setIsSubmitting(false);
          isSubmittingRef.current = false;
          const pendingSubmission = {
            formData,
            thumbnailAvif,
            galleryAvif,
            faqs,
            pricingTiers,
            features,
            autofillUrl,
            launchTier,
            isAuthorizedConfirmed,
          };
          try {
            localStorage.setItem("tlf_pending_submission", secretFreeJson(pendingSubmission));
            localStorage.setItem("tlf_submit_draft", secretFreeJson(pendingSubmission));
          } catch {}
          window.location.assign(`/handler/sign-in?after_auth_return_to=${encodeURIComponent("/submit?auto_submit=1")}`);
          return;
        }

        // Display conflict/error natively inside the "Dispatching Product Shipment" modal!
        setSubmissionError(subRes.error);
        if (subRes.conflict) {
          setSubmissionConflict(subRes.conflict);
        }
        return;
      }
      const sub = subRes.submission;

      if (formData.apiKey) {
        try {
          await savePaymentApiKey({
            provider: formData.pricingPartner || "stripe",
            apiKey: formData.apiKey,
          });
        } catch {
          // Non-blocking if revenue key save hits an edge case
        }
      }

      try {
        localStorage.removeItem("tlf_pending_submission");
        localStorage.removeItem("tlf_submit_draft");
      } catch {}

      if (launchTier === 5 || launchTier === 10) {
        setIsSubmitting(true);
        try {
          const res = await fetch("/api/checkout/dodo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              submissionId: sub.id,
              tier: launchTier,
              returnTo: "submit",
            }),
          });
          const dodoData = await res.json();
          if (dodoData.checkoutUrl) {
            window.location.href = dodoData.checkoutUrl;
            return; // Redirect to checkout: DO NOT show submitted queue screen beforehand!
          }
        } catch (e) {
          console.warn("[Submit] Dodo checkout initialization failed:", e);
        }
        // No checkout → unpaid: the launch is held as a draft, not queued.
        goToProfile("unpaid");
        return;
      }

      setQueuedSubmission({ id: sub.id, scheduledFor: sub.scheduledFor.toString(), launchTier: 0 });
      setSubmitted(true);
      goToProfile("queued", sub.id);
    } catch (err) {
      console.error("[submit] failed", err);
      const errMsg = err instanceof Error ? err.message : "Submission failed — please try again.";
      if (errMsg === "UNAUTHENTICATED") {
        setIsSubmitting(false);
        isSubmittingRef.current = false;
        const pendingSubmission = {
          formData,
          thumbnailAvif,
          galleryAvif,
          faqs,
          pricingTiers,
          features,
          autofillUrl,
          launchTier,
          isAuthorizedConfirmed,
        };
        try {
          localStorage.setItem("tlf_pending_submission", secretFreeJson(pendingSubmission));
          localStorage.setItem("tlf_submit_draft", secretFreeJson(pendingSubmission));
        } catch {}
        window.location.assign(`/handler/sign-in?after_auth_return_to=${encodeURIComponent("/submit?auto_submit=1")}`);
        return;
      }
      setSubmissionError(errMsg);
    } finally {
      isSubmittingRef.current = false;
      setIsUpdatingDraft(false);
      keepAsDraftIntentRef.current = false;
    }
  };

  // Step definitions for progress sidebar
  const STEP_DEFINITIONS = [
    { id: "section-01", step: 1, title: "01. Core Identity", sub: "Name, category, logo", optional: false },
    { id: "section-02", step: 2, title: "02. Pitch & Tiers", sub: "Summary, features, pricing", optional: false },
    { id: "section-03", step: 3, title: "03. Architecture", sub: "Tech stack, infra, API", optional: true, next: "section-04" },
    { id: "section-04", step: 4, title: "04. Founder Story", sub: "Origin, thesis", optional: true, next: "section-05" },
    { id: "section-05", step: 5, title: "05. Changelog", sub: "Release notes, milestones", optional: true, next: SHOW_REVENUE_SDK ? "section-06" : "section-07" },
    { id: "section-06", step: 6, title: "06. Revenue SDK", sub: "Automated SDK integration", optional: true, next: "section-07" },
    { id: "section-07", step: 7, title: `${stepNo(7)}. FAQ & Support`, sub: "FAQ pairs, support info", optional: false },
  ].filter((d) => VISIBLE_STEPS.includes(d.step));

  const formHasContent =
    Object.entries(formData).some(([k, v]) =>
      k === "revenueVerified" ? v === true : typeof v === "string" && v.trim().length > 0,
    ) ||
    features.some((f) => f.trim().length > 0) ||
    pricingTiers.some((t) => t.specs.trim().length > 0 || t.price.trim().length > 0) ||
    faqs.some((f) => f.q.trim().length > 0 || f.a.trim().length > 0) ||
    thumbnailAvif.length > 0 ||
    galleryAvif.length > 0;

  // A new visitor with nothing filled in gets the URL-first start screen instead
  // of the seven-section form. Drafts, edits and post-sign-in or post-checkout
  // returns all go straight to the form.
  const isFreshVisit =
    !isEmbeddedMode &&
    !isEditMode &&
    !initialProductData &&
    !isAutoSubmitting &&
    !autoSaveDraftParam &&
    !searchParams?.get("checkout") &&
    !submitted &&
    !manualEntry &&
    !formHasContent;

  const fieldTotals = STEP_DEFINITIONS.reduce(
    (sum, def) => {
      const { filled, total } = stepFieldProgress(def.step);
      return { filled: sum.filled + filled, total: sum.total + total };
    },
    { filled: 0, total: 0 },
  );

  const progressSidebar = (
    <>
      {/* Breadcrumb — in edit mode we route back to the profile so the
          user doesn't lose their place; otherwise back to the feed. */}
      <div className="flex items-center justify-between shrink-0 gap-3 font-sans">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-dim overflow-x-auto no-scrollbar py-0.5 min-w-0">
          <Link
            href="/"
            className="hover:text-ink transition-colors flex items-center gap-1 shrink-0"
          >
            <span>Home</span>
          </Link>
          <span className="text-ink-faint shrink-0">/</span>
          {editTarget ? (
            <>
              <Link href="/profile" className="hover:text-ink transition-colors shrink-0">
                Profile
              </Link>
              <span className="text-ink-faint shrink-0">/</span>
              <span className="text-ink font-semibold truncate max-w-[160px] sm:max-w-none">
                Edit Launch
              </span>
            </>
          ) : (
            <span className="text-ink font-semibold shrink-0">
              Submit Product
            </span>
          )}
        </nav>

        <Link
          href={editTarget ? "/profile" : "/"}
          className="text-xs text-ink-dim hover:text-ink hidden sm:flex items-center gap-1 shrink-0"
        >
          {editTarget ? "← Back to Profile" : "← Feed"}
        </Link>
      </div>


      {/* Shipment meter — progress ring + next step */}
      {(() => {
        const nextStep = STEP_DEFINITIONS.find((st) => !getStepStatus(st.step) && !isStepSkipped(st.step));
        const r = 26;
        const circ = 2 * Math.PI * r;
        const goTo = (id: string) => {
          if (activeTab !== "builder") setActiveTab("builder");
          setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
        };
        return (
          <section aria-label="Shipment meter" className="mt-4 rounded-[var(--radius-card)] border border-hairline bg-card p-4 font-sans">
            <div className="flex items-center gap-3.5">
              <div className="relative w-16 h-16 shrink-0" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Submission completeness">
                <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90" aria-hidden>
                  <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-surface)" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r={r}
                    fill="none"
                    stroke={progressPercent >= 100 ? "var(--color-verified)" : "var(--color-signal)"}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * (1 - Math.min(100, progressPercent) / 100)}
                    style={{ transition: "stroke-dashoffset 400ms ease" }}
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-display font-black text-[15px] text-ink tabular-nums">
                  {progressPercent}%
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-ink-faint">Shipment meter</p>
                <p className="text-sm font-semibold text-ink leading-snug">
                  {completedSteps === TOTAL_STEPS
                    ? "Ready to ship"
                    : `${TOTAL_STEPS - completedSteps} of ${TOTAL_STEPS} steps left`}
                </p>
                <p className="text-xs text-ink-dim">
                  Goes live <LaunchTime />
                </p>
              </div>
            </div>
            {nextStep && (
              <button
                type="button"
                onClick={() => goTo(nextStep.id)}
                className="mt-3.5 w-full flex items-center justify-between gap-2 h-10 px-3.5 rounded-full bg-ink text-void text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <span className="truncate">Continue: {nextStep.title.replace(/^\d+\.\s*/, "")}</span>
                <span aria-hidden>→</span>
              </button>
            )}
          </section>
        );
      })()}

      {/* Step timeline */}
      <ol className="mt-4 relative font-sans" aria-label="Submission steps">
        <span className="absolute left-[13px] top-3 bottom-3 w-px bg-hairline" aria-hidden />
        {STEP_DEFINITIONS.map((step) => {
          const isDone = getStepStatus(step.step);
          const skipped = isStepSkipped(step.step);
          const { filled, total } = stepFieldProgress(step.step);
          const pct = total > 0 ? Math.round((filled / total) * 100) : skipped ? 100 : 0;
          const state = skipped ? "skipped" : isDone ? "done" : pct > 0 ? "progress" : "todo";
          const num = step.step.toString().padStart(2, "0");
          return (
            <li key={step.step} className="relative pl-9 py-1.5">
              <span
                className={`absolute left-0 top-2.5 w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-mono font-bold ring-4 ring-void ${
                  state === "done"
                    ? "bg-verified text-white"
                    : state === "skipped"
                    ? "bg-surface text-ink-faint border border-hairline"
                    : state === "progress"
                    ? "bg-signal text-white"
                    : "bg-card text-ink-dim border border-hairline"
                }`}
                aria-hidden
              >
                {state === "done" ? "✓" : state === "skipped" ? "–" : num}
              </span>
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab !== "builder") setActiveTab("builder");
                    setTimeout(() => document.getElementById(step.id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                  }}
                  className="group flex-1 min-w-0 text-left rounded-xl px-2.5 py-2 -my-0.5 hover:bg-surface transition-colors"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[13px] font-semibold truncate ${
                        state === "skipped" ? "text-ink-faint line-through" : "text-ink group-hover:text-signal"
                      }`}
                    >
                      {step.title.replace(/^\d+\.\s*/, "")}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-mono font-semibold tabular-nums ${
                        state === "done" ? "text-verified" : state === "progress" ? "text-signal" : "text-ink-faint"
                      }`}
                    >
                      {state === "skipped" ? "Skipped" : `${pct}%`}
                    </span>
                  </span>
                  <span className="block text-[11px] text-ink-faint truncate">
                    {total > 0 && !skipped ? `${filled}/${total} · ${step.sub}` : step.sub}
                  </span>
                  {total > 0 && !skipped && (
                    <span className="mt-1.5 block h-1 rounded-full bg-surface overflow-hidden" aria-hidden>
                      <span
                        className={`block h-full rounded-full transition-all duration-300 ${state === "done" ? "bg-verified" : "bg-signal"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                  )}
                </button>
                {step.optional && !isDone && step.next && (
                  <button
                    type="button"
                    onClick={() => handleSkipStep(step.step, step.next!)}
                    className="shrink-0 mt-2 h-6 px-2 rounded-full border border-hairline text-[10px] font-semibold text-ink-faint hover:text-signal hover:border-signal transition-colors"
                    aria-label={`Skip ${step.title}`}
                  >
                    Skip
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );

  const formContent = (
    <div className="space-y-6 pb-16 font-mono text-ink">
        {isFreshVisit && (
          <AutofillStart
            url={autofillUrl}
            onUrlChange={(value) => {
              setAutofillUrl(value);
              if (autofillError) setAutofillError("");
            }}
            onSubmit={handleAiAutofill}
            onManual={() => {
              setAutofillError("");
              setManualEntry(true);
              window.scrollTo({ top: 0 });
            }}
            isExtracting={isExtracting}
            error={autofillError}
          />
        )}

        {/* Tab Toggle Bar — hidden when editing in embedded mode */}
        {!isFreshVisit && !isEmbeddedMode && (
          <div className="sticky -top-4 z-30 bg-void -mt-4 pt-4 border-b border-hairline shrink-0">
            <div className="h-10 flex items-end justify-center gap-1.5 sm:gap-2 pb-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("builder")}
                className={`px-3 sm:px-4 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                  activeTab === "builder"
                    ? "bg-ink text-void"
                    : "text-ink-dim hover:text-ink border border-hairline bg-surface/50"
                }`}
              >
                [ FORM BUILDER ]
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("preview")}
                className={`px-3 sm:px-4 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                  activeTab === "preview"
                    ? "bg-signal text-void"
                    : "text-ink-dim hover:text-ink border border-hairline bg-surface/50"
                }`}
              >
                [ LIVE 360° PREVIEW ]
              </button>
            </div>
          </div>
        )}

        {/* MOBILE PROGRESS STRIP — visible only when the sidebar is hidden (<xl) */}
        <div className={`${isFreshVisit ? "hidden" : "xl:hidden"} border border-hairline bg-surface/40 p-3 space-y-2.5`}>
          <div className="flex items-center justify-between font-mono">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
              Shipment Meter
            </span>
            <span className="text-[10px] font-bold text-signal font-mono">
              {progressPercent}% · {completedSteps}/{TOTAL_STEPS}
            </span>
          </div>
          <div className="flex items-center gap-[3px] w-full">
            {Array.from({ length: 10 }).map((_, i) => {
              const isFilled = i < Math.round((progressPercent / 100) * 10);
              return (
                <div
                  key={i}
                  className={`h-1.5 flex-1 transition-all duration-300 ${isFilled ? "bg-signal" : "bg-surface/80 border border-hairline"}`}
                />
              );
            })}
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
            {STEP_DEFINITIONS.map((step) => {
              const isDone = getStepStatus(step.step);
              const skipped = isStepSkipped(step.step);
              const { filled, total } = stepFieldProgress(step.step);
              const pct = total > 0 ? Math.round((filled / total) * 100) : skipped ? 100 : 0;
              return (
                <button
                  key={step.step}
                  type="button"
                  onClick={() => {
                    if (activeTab !== "builder") setActiveTab("builder");
                    setTimeout(() => {
                      const el = document.getElementById(step.id);
                      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 50);
                  }}
                  className={`shrink-0 px-2 py-1 border text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isDone && !skipped
                      ? "border-emerald-500/60 text-emerald-500 bg-surface"
                      : skipped
                        ? "border-hairline text-ink-faint bg-surface line-through"
                        : pct > 0
                          ? "border-signal/60 text-signal bg-surface"
                          : "border-hairline text-ink-dim bg-void"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-lg ${
                      isDone && !skipped ? "bg-emerald-500" : pct > 0 ? "bg-signal" : "bg-hairline"
                    }`}
                  />
                  <span>{step.title.split(".")[0]}</span>
                  <span className="opacity-70">{skipped ? "SKIP" : `${pct}%`}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Page Header — hidden when editing in embedded mode */}
        {!isFreshVisit && !isEmbeddedMode && (
          <div className="border border-hairline bg-surface/40 p-4 sm:p-8 space-y-4">
            <div className="border-b border-hairline pb-4 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
                <h1 className="font-mono text-xl sm:text-3xl font-bold uppercase tracking-wider text-ink">
                  {isEditMode ? "Update Product Details" : "Submit Your Product"}
                </h1>
                <span className="text-[10px] font-mono px-2.5 py-1 border border-signal/60 bg-signal/10 text-signal uppercase font-bold flex items-center gap-1.5 self-start sm:shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
                  {isEditMode ? "EDITING LIVE PRODUCT" : <>NEXT RELEASE: <LaunchTime showIst /></>}
                </span>
              </div>
              <p className="text-xs text-ink-dim leading-relaxed">
                Launch your software tool on the weekly leaderboard with full 360-degree product intelligence, architecture specs, founder story, and revenue transparency. Submissions are queued for the upcoming <LaunchTime showIst /> daily release.
              </p>
            </div>

            {/* 1-Click AI Autofill Bar */}
            <form
              onSubmit={handleAiAutofill}
              className="p-4 border border-signal/40 bg-surface/60 space-y-3"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-signal uppercase tracking-wider flex items-center gap-1.5">
                  Prep your launch from your link
                </span>
                <span className="text-[10px] text-ink-faint">
                  Website or GitHub repo
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 sm:items-stretch">
                <input
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={autofillUrl}
                  onChange={(e) => {
                    setAutofillUrl(e.target.value);
                    if (autofillError) setAutofillError("");
                  }}
                  placeholder="yourproduct.com"
                  aria-label="Your website or GitHub repo link"
                  className="w-full sm:flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 border border-hairline bg-void text-base sm:text-xs font-mono text-ink placeholder:text-ink-faint focus:outline-none focus:border-signal"
                />
                <button
                  type="submit"
                  disabled={isExtracting}
                  aria-busy={isExtracting}
                  className="tlf-prep-btn min-h-[42px] sm:min-h-0 rounded-full pl-1 pr-4 py-1 text-white text-xs font-semibold shrink-0 cursor-pointer disabled:cursor-wait flex items-center justify-center gap-2"
                >
                  <span className="tlf-prep-rocket h-7 w-7" aria-hidden>
                    <RocketIcon className={`tlf-rk-icon w-4 h-4 ${isExtracting ? "tlf-rk-prepping" : ""}`} />
                  </span>
                  <span>{isExtracting ? "Prepping launch" : "Prep my launch"}</span>
                </button>
                {(() => {
                  const hasContent = formHasContent || autofillUrl.trim().length > 0;
                  return (
                    <button
                      type="button"
                      onClick={handleClearForm}
                      disabled={!hasContent}
                      title={hasContent ? "Click twice to wipe every field" : "Form is already empty"}
                      className={`min-h-[42px] sm:min-h-0 px-3 py-2 border text-[11px] font-bold uppercase tracking-wider transition-colors shrink-0 flex items-center justify-center gap-1.5 ${
                        !hasContent
                          ? "border-hairline/40 bg-void/40 text-ink-faint cursor-not-allowed opacity-50"
                          : clearArmed
                          ? "border-signal bg-signal/10 text-signal cursor-pointer"
                          : "border-hairline bg-void text-ink-dim hover:text-signal hover:border-signal cursor-pointer"
                      }`}
                    >
                      <span>⨯</span>
                      <span>{clearArmed && hasContent ? "Click Again to Confirm" : "Clear Form"}</span>
                    </button>
                  );
                })()}
              </div>
              {autofillError && (
                <div className="text-[11px] font-mono text-signal border border-signal/40 bg-void px-3 py-2 uppercase tracking-wider">
                  ⚠ {autofillError}
                </div>
              )}
              {autofillMeta && !autofillError && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-ink">
                    <span className="text-verified">✓</span> Draft ready: {fieldTotals.filled} of {fieldTotals.total} fields filled from {autofillMeta.pagesCrawled} page{autofillMeta.pagesCrawled === 1 ? "" : "s"}
                    {autofillMeta.githubStars !== null ? ` · ${autofillMeta.githubStars.toLocaleString()} ★ github` : ""}
                    {autofillMeta.keptCount > 0 ? ` · Kept what you typed in ${autofillMeta.keptCount} field${autofillMeta.keptCount === 1 ? "" : "s"}` : ""}
                  </div>
                  <div className="flex items-start gap-2 px-3 py-2.5 border border-hairline bg-void text-[10px] font-mono text-ink-dim leading-relaxed">
                    <span className="text-signal font-bold shrink-0 mt-px">TIP →</span>
                    <span>
                      <span className="text-ink font-bold uppercase tracking-wider">Fields left empty were not found on your site.</span>{" "}
                      The extractor only fills what it can verify &mdash; fill the blanks yourself. Unique, human-written taglines, features, pricing, and FAQs drive{" "}
                      <span className="text-ink">organic reach</span>, backlinks, and referrals over the weeks after launch. Treat this as a draft, not a final.
                    </span>
                  </div>
                </div>
              )}
            </form>
          </div>
        )}

        {isAutoSubmitting && (() => {
          const stages: Record<typeof autoSubmitStage, { title: string; body: React.ReactNode }> = {
            restoring: {
              title: "Restoring your draft…",
              body: <>Reading the details you filled in before signing in.</>,
            },
            authenticating: {
              title: "Verifying session…",
              body: <>Confirming you&apos;re signed in with your account.</>,
            },
            creating: {
              title: "Registering into the daily queue…",
              body: (
                <>
                  Registering <strong className="text-ink">{formData.name || "your product"}</strong> for the next <LaunchTime /> drop.
                </>
              ),
            },
            redirecting_payment: {
              title: "Redirecting to secure checkout…",
              body: (
                <>
                  Opening Dodo Payments to complete your <strong className="text-ink">
                    {(draftLoaded && (formData as any) && launchTier === 10) ? "featured" : "priority"}
                  </strong> launch upgrade. Do not close this tab.
                </>
              ),
            },
            done: {
              title: "Finalizing…",
              body: <>Loading your queued launch card.</>,
            },
          };
          const s = stages[autoSubmitStage];
          return (
            <div className="border border-signal bg-surface p-8 text-center space-y-4 font-mono">
              <div className="w-12 h-12 border border-signal bg-void mx-auto flex items-center justify-center font-display font-black text-xl text-signal animate-spin">
                ⟳
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold uppercase tracking-wider text-ink">{s.title}</h3>
                <p className="text-xs text-ink-dim max-w-md mx-auto">{s.body}</p>
              </div>
              <div className="flex items-center justify-center gap-1.5 pt-1" aria-hidden="true">
                {(["restoring", "authenticating", "creating", "redirecting_payment", "done"] as const).map((k) => {
                  const order: Record<string, number> = {
                    restoring: 0, authenticating: 1, creating: 2, redirecting_payment: 3, done: 4,
                  };
                  const active = order[k] <= order[autoSubmitStage];
                  const skipPay = launchTier === 0 && k === "redirecting_payment";
                  if (skipPay) return null;
                  return (
                    <span
                      key={k}
                      className={`h-1 w-6 ${active ? "bg-signal" : "bg-hairline"}`}
                    />
                  );
                })}
              </div>
            </div>
          );
        })()}

        {submitted && (
          editTarget?.kind === "product" ? (
            <div className="border border-signal bg-surface p-8 text-center space-y-6">
              <div className="w-16 h-16 border border-signal bg-void mx-auto flex items-center justify-center font-display font-black text-2xl text-signal">
                ✓
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold uppercase tracking-wider text-ink">
                  Product Updated Successfully!
                </h2>
                <p className="text-xs text-ink-dim max-w-lg mx-auto">
                  <strong className="text-ink">{formData.name}</strong> has been updated. Your changes are live on the product page immediately and were not re-queued.
                </p>
              </div>

              <div className="p-4 border border-hairline bg-void text-left max-w-md mx-auto space-y-2 text-xs font-mono">
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Product:</span>
                  <span className="text-ink font-bold">{formData.name}</span>
                </div>
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Status:</span>
                  <span className="text-signal font-bold">LIVE (Updated)</span>
                </div>
                {formData.websiteUrl && (
                  <div className="flex justify-between">
                    <span className="text-ink-faint">Website:</span>
                    <span className="text-ink truncate max-w-[220px]">{formData.websiteUrl}</span>
                  </div>
                )}
              </div>

              <BroadcastChannelsCTA productName={formData.name} mode="edit" />

              <div className="pt-2 flex items-center justify-center gap-4 flex-wrap">
                <Link
                  href={`/product/${updatedProductSlug || slugify(formData.name)}`}
                  className="px-6 py-2.5 bg-signal text-void text-xs font-bold hover:bg-signal/90 transition-colors"
                >
                  View Live Product Page ↗
                </Link>
                <Link
                  href="/profile"
                  className="px-6 py-2.5 border border-hairline bg-surface text-ink text-xs font-bold hover:bg-raised transition-colors"
                >
                  Return to Founder Dashboard →
                </Link>
              </div>
            </div>
          ) : (
            <div className="border border-signal bg-surface p-8 text-center space-y-6">
              <div className="w-16 h-16 border border-signal bg-void mx-auto flex items-center justify-center font-display font-black text-2xl text-signal">
                01
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold uppercase tracking-wider text-ink">
                  Shipment Successfully Queued!
                </h2>
                <p className="text-xs text-ink-dim max-w-lg mx-auto">
                  <strong className="text-ink">{formData.name}</strong> has been registered in the daily launch queue. You&#39;ll receive an email the moment your product goes live.
                </p>
                <p className="text-xs text-ink max-w-lg mx-auto pt-1">{withLaunchTime(MANUAL_REVIEW_NOTICE)}</p>
              </div>

              {queuedSubmission && (
                <div className="max-w-md mx-auto">
                  <SubmissionTimer target={queuedSubmission.scheduledFor} label="GOES LIVE IN" />
                </div>
              )}

              {/* Launch Tier Confirmation Badge */}
              {queuedSubmission?.launchTier === 5 ? (
                <div className="p-3.5 border border-signal/40 bg-signal/10 text-signal text-xs font-mono font-bold uppercase flex items-center justify-center gap-2 max-w-md mx-auto">
                  <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
                  <span>$5 Featured Launch Confirmed · Featured Ticker Placement Live Now for 30 Days</span>
                </div>
              ) : queuedSubmission?.launchTier === 10 ? (
                <div className="p-3.5 border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8] text-xs font-mono font-bold uppercase flex items-center justify-center gap-2 max-w-md mx-auto">
                  <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse" />
                  <span>$10 Spotlight Placement Confirmed · Featured + Spotlight Placement Live Now for 30 Days</span>
                </div>
              ) : (
                <>
                  <div className="p-3 border border-hairline bg-void text-ink-dim text-xs font-mono uppercase flex items-center justify-center gap-2 max-w-md mx-auto">
                    <span>✓</span>
                    <span>Free Launch Placement Confirmed · 100% Free Forever</span>
                  </div>
                  {/* Free launches: offer the existing paid placements, without pressure. */}
                  <div className="max-w-md mx-auto rounded-[var(--radius-card)] border border-signal/30 bg-signal/5 p-4 text-left font-sans">
                    <p className="text-sm font-semibold text-ink">Want more eyes on launch day?</p>
                    <p className="mt-1 text-xs text-ink-dim leading-relaxed">
                      Book the sidebar Spotlight for this launch from $1 for 3 days, or add 30 days in the Featured ticker for $5 once it is live.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link href="/spotlight/book" className="inline-flex h-9 items-center rounded-full bg-signal px-4 text-xs font-semibold text-white hover:brightness-110">
                        Book a Spotlight slot
                      </Link>
                      <Link href="/pricing" className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-xs font-medium text-ink hover:bg-surface">
                        See pricing
                      </Link>
                    </div>
                  </div>
                </>
              )}

              <div className="p-4 border border-hairline bg-void text-left max-w-md mx-auto space-y-2 text-xs font-mono">
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Product:</span>
                  <span className="text-ink font-bold">{formData.name}</span>
                </div>
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Launch Tier:</span>
                  <span className={`font-bold ${
                    queuedSubmission?.launchTier === 5
                      ? "text-signal"
                      : queuedSubmission?.launchTier === 10
                        ? "text-[#38BDF8]"
                        : "text-ink"
                  }`}>
                    {queuedSubmission?.launchTier === 5
                      ? "$5 · FEATURED LAUNCH (30D)"
                      : queuedSubmission?.launchTier === 10
                        ? "$10 · PREMIUM SPOTLIGHT (30D)"
                        : "$0 · FREE LAUNCH"}
                  </span>
                </div>
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Founder:</span>
                  <span className="text-ink">{formData.makerName} ({formData.makerHandle})</span>
                </div>
                <div className="flex justify-between border-b border-hairline pb-1">
                  <span className="text-ink-faint">Verified Revenue:</span>
                  <span className="text-ink">{formData.revenue || "None"}</span>
                </div>
                <div className="flex justify-between flex-wrap gap-1">
                  <span className="text-ink-faint">Scheduled Release:</span>
                  <span className="text-signal font-bold">
                    {queuedSubmission?.scheduledFor
                      ? <LocalReleaseDate value={queuedSubmission.scheduledFor} />
                      : <LaunchTime showIst />}
                  </span>
                </div>
                <div className="flex justify-between border-t border-hairline/60 pt-1 text-[11px]">
                  <span className="text-ink-faint">Auto-Publish Time:</span>
                  <span className="text-ink font-bold"><LaunchTime showIst /></span>
                </div>
              </div>

              <BroadcastChannelsCTA productName={formData.name} mode="new" />

              <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                <button
                  onClick={() => {
                    resetSubmitFormState();
                    setQueuedSubmission(null);
                    setSubmitted(false);
                  }}
                  className="px-6 py-2.5 border border-signal bg-void text-signal text-xs font-bold hover:bg-signal/10 transition-colors cursor-pointer"
                >
                  + Submit Another Product
                </button>
                <Link
                  href="/profile"
                  className="px-6 py-2.5 bg-signal text-void text-xs font-bold hover:bg-signal/90 transition-colors"
                >
                  Go to My Profile →
                </Link>
                {queuedSubmission?.id && (
                  <Link
                    href={`/submit?edit=sub:${queuedSubmission.id}`}
                    className="px-6 py-2.5 border border-hairline bg-surface text-ink text-xs font-bold hover:bg-raised transition-colors cursor-pointer"
                  >
                    Edit This Submission
                  </Link>
                )}
              </div>
            </div>
          )
        )}

        {!isFreshVisit && !submitted && activeTab === "builder" && (
          /* Form Builder Sections */
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 01: Core Hero Metadata */}
            <div id="section-01" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider">
                  01. Core Identity & Hero Media
                </h2>
                <span className="text-xs text-ink-faint">REQUIRED *</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Product Name *
                    </label>
                    <span className={`text-[10px] font-mono ${
                      formData.name.length > 120 ? "text-signal font-bold animate-pulse" : "text-ink-faint"
                    }`}>
                      {formData.name.length > 120
                        ? `⚠ Exceeded by ${formData.name.length - 120} chars (${formData.name.length}/120)`
                        : `${formData.name.length}/120`}
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => handleInputChange("name", e.target.value)}
                    placeholder="e.g. Synthwave AI"
                    className={`w-full px-3 py-2 border bg-void text-xs font-mono text-ink focus:outline-none transition-colors ${
                      formData.name.length > 120 ? "border-signal bg-signal/[0.03]" : "border-hairline focus:border-ink"
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Category *
                  </label>
                  <BrutalistCategorySelect
                    value={formData.category}
                    onChange={(val) => handleInputChange("category", val)}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Tagline (One sentence hook) *
                    </label>
                    <span className={`text-[10px] font-mono ${
                      formData.tagline.length > 180 ? "text-signal font-bold animate-pulse" : "text-ink-faint"
                    }`}>
                      {formData.tagline.length > 180
                        ? `⚠ Exceeded by ${formData.tagline.length - 180} chars (${formData.tagline.length}/180)`
                        : `${formData.tagline.length}/180`}
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={formData.tagline}
                    onChange={(e) => handleInputChange("tagline", e.target.value)}
                    placeholder="e.g. AI code review engine that understands your entire repository graph"
                    className={`w-full px-3 py-2 border bg-void text-xs font-mono text-ink focus:outline-none transition-colors ${
                      formData.tagline.length > 180 ? "border-signal bg-signal/[0.03]" : "border-hairline focus:border-ink"
                    }`}
                  />
                  {formData.tagline.length > 180 && (
                    <p className="text-[10px] font-mono text-signal font-bold">
                      ⚠ Tagline is too long. Please reduce it by {formData.tagline.length - 180} characters so it fits neatly across leaderboard cards and social embeds.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Maker Name *
                    </label>
                    <span className={`text-[10px] font-mono ${
                      formData.makerName.length > 80 ? "text-signal font-bold" : "text-ink-faint"
                    }`}>
                      {formData.makerName.length > 80
                        ? `⚠ Exceeded by ${formData.makerName.length - 80} chars`
                        : `${formData.makerName.length}/80`}
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={formData.makerName}
                    onChange={(e) => handleInputChange("makerName", e.target.value)}
                    placeholder="e.g. Alex Rivera"
                    className={`w-full px-3 py-2 border bg-void text-xs font-mono text-ink focus:outline-none transition-colors ${
                      formData.makerName.length > 80 ? "border-signal bg-signal/[0.03]" : "border-hairline focus:border-ink"
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Maker Handle (X / GitHub)
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono">
                      {formData.makerHandle ? `${formData.makerHandle.length}/40` : "OPTIONAL"}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={formData.makerHandle}
                    onChange={(e) => handleInputChange("makerHandle", e.target.value)}
                    placeholder="e.g. @alexrivera"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                {/* Product Tags / Keywords */}
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Product Search Tags &amp; Keywords (Optional)
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono">
                      COMMA SEPARATED · UP TO 5
                    </span>
                  </div>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) => handleInputChange("tags", e.target.value)}
                    placeholder="e.g. workspace, notes, collaboration, ai, productivity"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                  <p className="text-[10px] text-ink-faint font-mono pt-0.5">
                    Add optional search keywords or topic tags. These appear as clean tags in the action row on your live product page and improve search discoverability.
                  </p>
                </div>

                {/* Product Thumbnail / Image Upload (Auto-Converted to AVIF) */}
                <div className="space-y-2 sm:col-span-2 border border-hairline bg-surface/30 p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <label className="text-xs font-bold text-ink uppercase flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span>Product Thumbnail & Logo Upload</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 border border-signal text-signal uppercase font-bold shrink-0">
                        AUTO-CONVERTED TO .AVIF
                      </span>
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono shrink-0">
                      SUPPORTS PNG, JPG, WEBP, GIF, SVG
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 pt-1">
                    <div className="w-16 h-16 bg-surface border border-hairline shrink-0 flex items-center justify-center relative overflow-hidden">
                      {thumbnailAvif ? (
                        <>
                          <img width="64" height="64"
                            src={thumbnailAvif}
                            alt="AVIF Converted Preview"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setThumbnailAvif("");
                              setAvifMeta(null);
                            }}
                            className="absolute top-0.5 right-0.5 px-1 py-0.2 bg-black/80 text-white text-[9px] font-bold hover:bg-signal transition-colors cursor-pointer z-10"
                            title="Remove image"
                          >
                            ✕
                          </button>
                        </>
                      ) : (
                        <span className="font-mono text-xl font-bold text-ink">
                          {formData.name.substring(0, 2).toUpperCase() || "TL"}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 space-y-1.5 w-full min-w-0 max-w-full overflow-hidden">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="w-full max-w-full text-xs font-mono text-ink-dim file:mr-2 sm:file:mr-3 file:py-1.5 file:px-2.5 sm:file:px-3 file:border file:border-hairline file:bg-ink file:text-void file:text-[11px] sm:file:text-xs file:font-mono file:font-bold hover:file:bg-ink-dim file:cursor-pointer cursor-pointer overflow-hidden text-ellipsis"
                      />
                      <div className="flex items-center justify-between text-[10px] text-ink-faint">
                        <span className="break-words max-w-full">
                          {isConvertingAvif ? (
                            <span className="text-signal font-bold animate-pulse">
                              Processing & converting image to .AVIF format...
                            </span>
                          ) : avifMeta ? (
                            <span className="text-emerald-500 font-bold">
                              ✓ Successfully converted image to {avifMeta.format} ({avifMeta.sizeKb} KB)
                            </span>
                          ) : (
                            "Upload any image file to convert it automatically into ultra-compressed .AVIF format."
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Website URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={formData.websiteUrl}
                    onChange={(e) => handleInputChange("websiteUrl", e.target.value)}
                    placeholder="https://synthwave.ai"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                {/* Product Screenshots & Demo Gallery Upload (Auto-Converted to AVIF) */}
                <div className="space-y-3 sm:col-span-2 border border-hairline bg-surface/30 p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                    <label className="text-xs font-bold text-ink uppercase flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span>Product Screenshots & UI Gallery *</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 border border-signal text-signal uppercase font-bold shrink-0">
                        AUTO-CONVERTED TO .AVIF
                      </span>
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono shrink-0">
                      REQUIRED · AT LEAST 1 · UP TO 4
                    </span>
                  </div>

                  {/* Uploaded Gallery Grid */}
                  {galleryAvif.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 pt-1">
                      {galleryAvif.map((imgUrl, idx) => (
                        <div key={idx} className="relative group border border-hairline bg-surface h-24 overflow-hidden">
                          <img width="64" height="64" src={imgUrl} alt={`Screenshot ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeGalleryImage(idx)}
                            className="absolute top-1 right-1 px-1.5 py-0.5 bg-black/80 text-white text-[10px] font-bold hover:bg-signal transition-colors cursor-pointer z-10"
                          >
                            ✕
                          </button>
                          <span className="absolute bottom-1 left-1 px-1 py-0.2 bg-black/70 text-[9px] text-emerald-400 font-mono">
                            .AVIF
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {galleryAvif.length < 4 && (
                    <div className="pt-1 min-w-0 max-w-full overflow-hidden space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          onChange={handleGalleryUpload}
                          className="flex-1 min-w-0 text-xs font-mono text-ink-dim file:mr-2 sm:file:mr-3 file:py-1.5 file:px-2.5 sm:file:px-3 file:border file:border-hairline file:bg-ink file:text-void file:text-[11px] sm:file:text-xs file:font-mono file:font-bold hover:file:bg-ink-dim file:cursor-pointer cursor-pointer overflow-hidden text-ellipsis"
                        />
                        {formData.websiteUrl && (
                          <button
                            type="button"
                            onClick={handleCaptureScreenshot}
                            disabled={isCapturingScreenshot || !formData.websiteUrl.trim()}
                            className="shrink-0 px-3 py-1.5 border border-hairline bg-surface text-[11px] font-mono font-bold uppercase hover:bg-raised hover:border-ink/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                          >
                            {isCapturingScreenshot ? (
                              <>
                                <span className="inline-block w-3 h-3 border-2 border-ink-dim border-t-transparent rounded-full animate-spin" />
                                Capturing…
                              </>
                            ) : (
                              <>📸 Capture Homepage</>
                            )}
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-ink-faint font-mono break-words">
                        {isCapturingScreenshot
                          ? "Waiting for the homepage to finish loading, then capturing a 1200×630 snapshot and converting to .AVIF… (this can take 15–30 seconds)"
                          : isConvertingGallery
                          ? "Converting uploaded screenshots to high-density .AVIF format..."
                          : snapshotFailed
                          ? "We couldn't capture your homepage. Try Capture Homepage again, or upload a screenshot."
                          : `Upload up to ${4 - galleryAvif.length} product screenshot images (PNG, JPG, WebP) to display UI previews.`}
                      </p>
                    </div>
                  )}
                </div>

                {/* Product Demo Video Walkthrough URL */}
                <div className="space-y-1.5 sm:col-span-2 border border-hairline bg-surface/30 p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <label className="text-xs font-bold text-ink uppercase flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span>Product Demo Video Walkthrough URL</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 border border-signal text-signal uppercase font-bold shrink-0">
                        FULL-WIDTH PLAYER EMBED
                      </span>
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono shrink-0">
                      OPTIONAL · YOUTUBE / LOOM / VIMEO / MP4
                    </span>
                  </div>
                  <input
                    type="url"
                    value={formData.videoUrl}
                    onChange={(e) => handleInputChange("videoUrl", e.target.value)}
                    placeholder="e.g. https://www.youtube.com/watch?v=... or https://www.loom.com/share/..."
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                  <p className="text-[10px] text-ink-faint font-mono pt-1 break-words">
                    Provide a YouTube, Loom, Vimeo, or direct video link. It will automatically render in an interactive, responsive full-width video player on your product page.
                  </p>
                </div>

                {/* Product Source Code / GitHub Repository URL */}
                <div className="space-y-1.5 sm:col-span-2 border border-hairline bg-surface/30 p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <label className="text-xs font-bold text-ink uppercase flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span>Source Code / GitHub Repository URL</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 border border-hairline text-ink-dim uppercase font-bold shrink-0">
                        OPTIONAL · OPEN SOURCE
                      </span>
                    </label>
                    <span className="text-[10px] text-ink-faint font-mono shrink-0">
                      GITHUB / GITLAB / CODE REPOSITORY
                    </span>
                  </div>
                  <input
                    type="url"
                    value={formData.githubUrl}
                    onChange={(e) => handleInputChange("githubUrl", e.target.value)}
                    placeholder="e.g. https://github.com/your-username/your-repository"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                  <p className="text-[10px] text-ink-faint font-mono pt-1 break-words">
                    If your software is open source or has a public codebase repository, enter the URL here. A direct repository link button will be featured on your live product page and architecture breakdown.
                  </p>
                </div>
              </div>
            </div>

            {/* Section 02: 360° Overview & Pitch Details */}
            <div id="section-02" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider">
                  02. 360° Overview & Pitch Details
                </h2>
                <span className="text-xs text-ink-faint">TAB 1 SPECS</span>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Executive Pitch Summary *
                    </label>
                    <span className={`text-[10px] font-mono tabular-nums ${
                      formData.overviewPitch.length >= 1500
                        ? "text-[#00D97E]"
                        : formData.overviewPitch.length >= 800
                        ? "text-amber-400"
                        : "text-ink-faint"
                    }`}>
                      {formData.overviewPitch.length} / 1500 MIN
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    required
                    value={formData.overviewPitch}
                    onChange={(e) => handleInputChange("overviewPitch", e.target.value)}
                    placeholder="Provide a comprehensive summary of what your product solves and why it matters. Include the core problem, your solution approach, key differentiators, and the impact it delivers. The more detail you provide here, the better your listing will rank and convert. Aim for 1500–2000 characters."
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink leading-relaxed resize-y"
                  />
                  {formData.overviewPitch.length < 1500 && formData.overviewPitch.length > 0 && (
                    <p className="text-[10px] font-mono text-ink-faint">
                      {1500 - formData.overviewPitch.length} more characters needed to meet the minimum.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">Core Features *</label>
                    <span className="text-[10px] font-mono text-ink-faint">{features.length}/20</span>
                  </div>
                  <div className="space-y-2">
                    {features.map((feat, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-ink-faint font-mono shrink-0 w-5">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <input
                          type="text"
                          value={feat}
                          onChange={(e) =>
                            setFeatures((prev) =>
                              prev.map((f, idx) => (idx === i ? e.target.value : f))
                            )
                          }
                          placeholder="e.g. Instant sub-second database branching"
                          className="flex-1 px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                        />
                        {features.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setFeatures((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-[10px] font-mono text-ink-faint hover:text-signal uppercase transition-colors cursor-pointer shrink-0"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {features.length < 20 && (
                    <button
                      type="button"
                      onClick={() => setFeatures((prev) => [...prev, ""])}
                      className="w-full py-2 border border-dashed border-hairline text-[10px] font-mono text-ink-dim uppercase hover:border-ink hover:text-ink transition-colors cursor-pointer"
                    >
                      + Add Feature ({features.length}/20)
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">
                      Target Audience & Ideal Customer Profile
                    </label>
                    <span className={`text-[10px] font-mono tabular-nums ${
                      formData.targetAudience.length >= 300
                        ? "text-signal"
                        : formData.targetAudience.length >= 150
                        ? "text-amber-400"
                        : "text-ink-faint"
                    }`}>
                      {formData.targetAudience.length} / 300
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={formData.targetAudience}
                    onChange={(e) => {
                      if (e.target.value.length <= 300) handleInputChange("targetAudience", e.target.value);
                    }}
                    placeholder="e.g. Indie hackers, AI SaaS founders, and high-throughput dev teams building real-time applications that need sub-10ms latency and zero-downtime deployments."
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink leading-relaxed resize-none"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-dim uppercase">Pricing Tiers</label>
                    <span className="text-[10px] font-mono text-ink-faint">{pricingTiers.length}/6</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pricingTiers.map((tier, i) => (
                      <div key={i} className="border border-hairline bg-void p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-ink-dim uppercase tracking-wider">
                            Tier {String(i + 1).padStart(2, "0")}
                          </span>
                          {pricingTiers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setPricingTiers((prev) => prev.filter((_, idx) => idx !== i))}
                              className="text-[10px] font-mono text-ink-faint hover:text-signal uppercase transition-colors cursor-pointer"
                            >
                              — Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-ink-dim uppercase">Tier Name</label>
                            <input
                              type="text"
                              value={tier.name}
                              onChange={(e) =>
                                setPricingTiers((prev) =>
                                  prev.map((t, idx) => (idx === i ? { ...t, name: e.target.value } : t))
                                )
                              }
                              placeholder="e.g. Free, Pro, Enterprise"
                              className="w-full px-3 py-2 border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-ink"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-ink-dim uppercase">Price</label>
                            <input
                              type="text"
                              value={tier.price}
                              onChange={(e) =>
                                setPricingTiers((prev) =>
                                  prev.map((t, idx) => (idx === i ? { ...t, price: e.target.value } : t))
                                )
                              }
                              placeholder="e.g. $29/mo"
                              className="w-full px-3 py-2 border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-ink"
                            />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-ink-dim uppercase">What&apos;s Included</label>
                          <textarea
                            value={tier.specs}
                            onChange={(e) =>
                              setPricingTiers((prev) =>
                                prev.map((t, idx) => (idx === i ? { ...t, specs: e.target.value } : t))
                              )
                            }
                            placeholder="e.g. 5GB Storage, Community Support, 1M API calls"
                            rows={2}
                            className="w-full px-3 py-2 border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-ink resize-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {pricingTiers.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPricingTiers((prev) => [...prev, { name: "", price: "", specs: "" }])}
                      className="w-full py-2.5 border border-dashed border-hairline text-[10px] font-mono text-ink-dim uppercase hover:border-ink hover:text-ink transition-colors cursor-pointer"
                    >
                      + Add Pricing Tier ({pricingTiers.length}/6)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Section 03: 360° Architecture & Technical Specs */}
            <div id="section-03" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                  <span>03. 360° Architecture & Technical Specs</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 border border-hairline text-ink-faint uppercase font-bold bg-void">
                    OPTIONAL SECTION
                  </span>
                </h2>
                <span className="text-xs text-ink-faint">TAB 2 SPECS</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Primary Tech Stack Tags (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={formData.techStack}
                    onChange={(e) => handleInputChange("techStack", e.target.value)}
                    placeholder="Next.js 16, React 19, TypeScript, Rust Engine, Neon Postgres, Tailwind CSS v4"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Infrastructure & Hosting Setup
                  </label>
                  <input
                    type="text"
                    value={formData.infraHosting}
                    onChange={(e) => handleInputChange("infraHosting", e.target.value)}
                    placeholder="Distributed AWS & Vercel Edge Mesh"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Source Code Repository URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={formData.githubUrl}
                    onChange={(e) => handleInputChange("githubUrl", e.target.value)}
                    placeholder="https://github.com/your-username/your-repo"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Open API / GraphQL Endpoint URL
                  </label>
                  <input
                    type="text"
                    value={formData.apiUrl}
                    onChange={(e) => handleInputChange("apiUrl", e.target.value)}
                    placeholder="https://api.yourproduct.com/v1/graphql"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Security & Compliance Standards
                  </label>
                  <input
                    type="text"
                    value={formData.securityStandards}
                    onChange={(e) => handleInputChange("securityStandards", e.target.value)}
                    placeholder="SOC2 Type II, Passkey Authentication, End-to-End Encryption"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>
              </div>
            </div>

            {/* Section 04: 360° Founder Story & Manifesto */}
            <div id="section-04" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                  <span>04. 360° Founder Story & Manifesto</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 border border-hairline text-ink-faint uppercase font-bold bg-void">
                    OPTIONAL SECTION
                  </span>
                </h2>
                <span className="text-xs text-ink-faint">TAB 3 SPECS</span>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Origin Story (Why did you build this?)
                  </label>
                  <textarea
                    rows={3}
                    value={formData.originStory}
                    onChange={(e) => handleInputChange("originStory", e.target.value)}
                    placeholder="Explain the background problem and what motivated you to launch this product."
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink leading-relaxed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Maker Thesis & Product Philosophy
                  </label>
                  <textarea
                    rows={2}
                    value={formData.makerThesis}
                    onChange={(e) => handleInputChange("makerThesis", e.target.value)}
                    placeholder="Your core engineering or design conviction."
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink leading-relaxed"
                  />
                </div>
              </div>
            </div>

            {/* Section 05: 360° Changelog & Milestones */}
            <div id="section-05" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider">
                  05. 360° Changelog & Milestones
                </h2>
                <span className="text-xs text-ink-faint">TAB 4 SPECS</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Latest Release Version & Title
                  </label>
                  <input
                    type="text"
                    value={formData.latestVersion}
                    onChange={(e) => handleInputChange("latestVersion", e.target.value)}
                    placeholder="v1.2.0 — Production Optimization Update"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Latest Changelog Summary
                  </label>
                  <input
                    type="text"
                    value={formData.latestChangelog}
                    onChange={(e) => handleInputChange("latestChangelog", e.target.value)}
                    placeholder="Reduced vector query latency to 1.8ms"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Q3 2026 Milestone
                  </label>
                  <input
                    type="text"
                    value={formData.roadmapQ3}
                    onChange={(e) => handleInputChange("roadmapQ3", e.target.value)}
                    placeholder="Global Read-Replicas in Tokyo and Frankfurt"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Q4 2026 Milestone
                  </label>
                  <input
                    type="text"
                    value={formData.roadmapQ4}
                    onChange={(e) => handleInputChange("roadmapQ4", e.target.value)}
                    placeholder="Native LLM Function Calling"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>
              </div>
            </div>

            {/* Section 06: Automated Revenue Provider SDK Integration (OPTIONAL, hidden for now) */}
            {SHOW_REVENUE_SDK && (
            <div id="section-06" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                  <span>06. Automated Revenue Provider SDK Integration</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 border border-hairline text-signal uppercase font-bold bg-void">
                    OPTIONAL SECTION
                  </span>
                </h2>
                <span className="text-xs text-ink-faint">TAB 5 SPECS</span>
              </div>

              <div className="space-y-4">
                {/* Toggle Checkbox */}
                <label className="flex items-start gap-3 p-3.5 border border-hairline bg-surface cursor-pointer hover:border-ink transition-colors">
                  <input
                    type="checkbox"
                    checked={enableRevenueSdk}
                    onChange={(e) => {
                      setEnableRevenueSdk(e.target.checked);
                      if (!e.target.checked) {
                        handleInputChange("revenue", "$0 / mo (Pre-Revenue)");
                      }
                    }}
                    className="w-4 h-4 accent-signal cursor-pointer mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-ink uppercase">
                      Enable Live Revenue Verification SDK (Optional)
                    </span>
                    <p className="text-[10px] text-ink-dim leading-relaxed">
                      Check this box if your product is generating revenue and you want to connect Stripe, Razorpay, Dodo, Paddle, etc. for verified badge telemetry and live revenue growth charts.
                    </p>
                  </div>
                </label>

                {!enableRevenueSdk ? (
                  <div className="p-3.5 border border-hairline bg-void/50 text-[11px] font-mono text-ink-dim flex items-center justify-between flex-wrap gap-2">
                    <span>Telemetry Status: <strong className="text-ink">$0 / mo (Pre-Revenue Launch)</strong></span>
                    <span className="text-[10px] border border-hairline px-2 py-0.5 text-ink-faint">PRE-REVENUE / UNVERIFIED</span>
                  </div>
                ) : (
                  <div className="space-y-4 pt-2">
                    {/* Provider Selection & SDK Key Input */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-ink-dim uppercase">
                          Select Payment / Revenue Provider *
                        </label>
                        <BrutalistProviderSelect
                          value={formData.pricingPartner || "stripe"}
                          onChange={(val) => {
                            const selectedProv = REVENUE_PROVIDERS.find(
                              (p) => p.id === val || p.name === val
                            );
                            setFormData((prev) => ({
                              ...prev,
                              pricingPartner: val,
                            }));
                          }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-ink-dim uppercase">
                            Read-Only API Key / Access Token *
                          </label>
                          {(() => {
                            const currProv =
                              REVENUE_PROVIDERS.find(
                                (p) =>
                                  p.id === formData.pricingPartner ||
                                  p.name === formData.pricingPartner
                              ) || REVENUE_PROVIDERS[0];
                            return (
                              <a
                                href={currProv.docUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] text-ink-faint hover:text-ink underline"
                              >
                                Get {currProv.name} Key ↗
                              </a>
                            );
                          })()}
                        </div>
                        <input
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          value={formData.apiKey || ""}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              apiKey: e.target.value,
                            }))
                          }
                          placeholder={
                            (
                              REVENUE_PROVIDERS.find(
                                (p) =>
                                  p.id === formData.pricingPartner ||
                                  p.name === formData.pricingPartner
                              ) || REVENUE_PROVIDERS[0]
                            ).placeholder
                          }
                          className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink font-mono"
                        />
                      </div>
                    </div>

                    {/* Provider SDK Specs */}
                    {(() => {
                      const activeProv =
                        REVENUE_PROVIDERS.find(
                          (p) =>
                            p.id === formData.pricingPartner ||
                            p.name === formData.pricingPartner
                        ) || REVENUE_PROVIDERS[0];
                      return (
                        <div className="p-3 border border-hairline bg-void/60 space-y-1 text-[11px] font-mono">
                          <div className="flex items-center justify-between text-ink font-bold">
                            <span className="flex items-center gap-2">
                              <PaymentProviderLogo id={activeProv.id} className="w-4 h-4 shrink-0" />
                              <span>SDK Engine: {activeProv.sdkName}</span>
                            </span>
                            <span className="text-ink-faint">Currency: {activeProv.currency}</span>
                          </div>
                          <p className="text-ink-dim text-[10px]">
                            {activeProv.description}
                          </p>
                        </div>
                      );
                    })()}

                    {/* Execute SDK Handshake Button */}
                    <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-hairline/60">
                      <button
                        type="button"
                        disabled={isExecutingSdk}
                        onClick={async () => {
                          setIsExecutingSdk(true);
                          // Same default the provider picker shows when nothing is chosen yet.
                          const prov = findRevenueProvider(formData.pricingPartner || "stripe");
                          try {
                            if (!prov) throw new Error("Choose your payment provider first.");
                            if (!formData.apiKey?.trim()) throw new Error(`Paste a read-only ${prov.name} key to verify revenue.`);
                            const res = await savePaymentApiKey({ provider: prov.id, apiKey: formData.apiKey });
                            if (!res.success) throw new Error(res.error);
                            setFormData((prev) => ({
                              ...prev,
                              revenue: res.mrrFormatted,
                              revenueVerified: true,
                              apiKey: "", // the key is stored encrypted server-side; drop it from the form
                            }));
                            setSdkLog(`${res.telemetryLog}\nKey on file: ${res.keyHint}`);
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : "Verification failed";
                            setSdkLog(`Not verified — ${msg}`);
                          } finally {
                            setIsExecutingSdk(false);
                          }
                        }}
                        className="px-4 py-2 bg-ink text-void text-xs font-bold uppercase hover:bg-ink-dim transition-colors shrink-0 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isExecutingSdk ? (
                          <>
                            <span className="w-2 h-2 rounded-full bg-[#00D97E] animate-pulse" />
                            <span>Verifying with provider…</span>
                          </>
                        ) : (
                          <span>
                            Verify live revenue with {findRevenueProvider(formData.pricingPartner)?.name ?? "your provider"}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 px-3 py-1.5 border border-hairline bg-void text-xs font-mono">
                        <span className="w-2 h-2 rounded-full bg-[#00D97E] animate-pulse shrink-0" />
                        <span className="text-ink-faint">MRR Status:</span>
                        <span className="text-ink font-bold">
                          {formData.revenue
                            ? `VERIFIED (${formData.revenue})`
                            : "READY FOR SDK HANDSHAKE"}
                        </span>
                      </div>
                    </div>

                    {sdkLog && (
                      <div className="p-3 border border-hairline bg-void text-[10px] font-mono text-[#00D97E] whitespace-pre-wrap leading-relaxed">
                        {sdkLog}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Section 07: 360° FAQ & Support */}
            <div id="section-07" className="border border-hairline bg-surface/30 p-4 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <h2 className="font-mono text-sm sm:text-base font-bold text-ink uppercase tracking-wider">
                  {stepNo(7)}. 360° FAQ & Support
                </h2>
                <span className="text-xs text-ink-faint">TAB 6 SPECS</span>
              </div>

              <div className="space-y-4">
                <div className="space-y-3">
                  {faqs.map((faq, i) => (
                    <div key={i} className="border border-hairline bg-void p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-ink-dim uppercase tracking-wider">
                          Q{String(i + 1).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFaqs((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-[10px] font-mono text-ink-faint hover:text-signal uppercase transition-colors cursor-pointer"
                        >
                          — Remove
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-ink-dim uppercase">Question</label>
                        <input
                          type="text"
                          value={faq.q}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((f, idx) => (idx === i ? { ...f, q: e.target.value } : f))
                            )
                          }
                          placeholder="e.g. How does pricing work?"
                          className="w-full px-3 py-2 border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-ink"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-ink-dim uppercase">Answer</label>
                        <textarea
                          value={faq.a}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((f, idx) => (idx === i ? { ...f, a: e.target.value } : f))
                            )
                          }
                          placeholder="e.g. We charge per seat, starting at $0 for solo builders..."
                          rows={2}
                          className="w-full px-3 py-2 border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-ink resize-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {faqs.length < 10 && (
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => [...prev, { q: "", a: "" }])}
                    className="w-full py-2.5 border border-dashed border-hairline text-[10px] font-mono text-ink-dim uppercase hover:border-ink hover:text-ink transition-colors cursor-pointer"
                  >
                    + Add Question ({faqs.length}/10)
                  </button>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-ink-dim uppercase">
                    Support Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.supportEmail}
                    onChange={(e) => handleInputChange("supportEmail", e.target.value)}
                    placeholder="support@yourproduct.com"
                    className="w-full px-3 py-2 border border-hairline bg-void text-xs font-mono text-ink focus:outline-none focus:border-ink"
                  />
                </div>
              </div>
            </div>

            {/* When will this go live? */}
            {!isEmbeddedMode && !(isEditMode && editTarget?.status !== "DRAFT") && <NextLaunchCountdown />}

            {/* Launch Pricing — what each tier actually gets */}
            {!isEmbeddedMode && (
              <section className="rounded-[var(--radius-card)] border border-hairline bg-card p-4 sm:p-6 space-y-4 font-sans" aria-labelledby="pricing-heading">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 id="pricing-heading" className="text-base font-semibold text-ink">Choose your launch</h2>
                    <p className="text-sm text-ink-dim">Every launch goes live on the board. Paid tiers are one-time and add 30 days of placement.</p>
                  </div>
                  <Link href="/pricing" target="_blank" className="shrink-0 text-sm font-medium text-signal hover:underline">
                    Compare plans
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {([
                    {
                      tier: 0 as const,
                      price: "$0",
                      name: "Free launch",
                      tag: "Community",
                      perks: [
                        "Live on the board at 6:00 AM IST",
                        "Permanent product page + founder profile",
                        "Launch announcement on our social channels",
                        "Winner badges if you finish top 3",
                        "Dofollow backlink while our badge is on your site",
                      ],
                      note: "Requires: embed our badge + upvote 3 launches",
                    },
                    {
                      tier: 5 as const,
                      price: "$5",
                      name: "Featured",
                      tag: "30 days",
                      perks: [
                        "Everything in Free — no badge or upvote steps",
                        "30 days in the Featured ticker on every page",
                        "Ticker links straight to your website",
                        "Dofollow backlink, no badge required",
                      ],
                      note: "1 placement · Featured ticker",
                    },
                    {
                      tier: 10 as const,
                      price: "$10",
                      name: "Premium Spotlight",
                      tag: "Best value",
                      perks: [
                        "Everything in Featured",
                        "30 days in the Featured ticker on every page",
                        "PLUS 30 days in the Spotlight rail (sidebar on desktop, top strip on mobile)",
                        "Shown ahead of free listings in both placements",
                      ],
                      note: "2 placements · Featured ticker + Spotlight",
                    },
                  ]).map((t) => {
                    const active = launchTier === t.tier;
                    return (
                      <button
                        key={t.tier}
                        type="button"
                        onClick={() => setLaunchTier(t.tier)}
                        aria-pressed={active}
                        className={`relative text-left rounded-xl border p-4 flex flex-col gap-3 transition-all ${
                          active ? "border-signal bg-signal-dim/40 shadow-[var(--shadow-card)]" : "border-hairline hover:border-ink-faint"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-ink">{t.name}</div>
                            <div className="mt-0.5 flex items-baseline gap-1">
                              <span className="font-display font-black text-2xl text-ink">{t.price}</span>
                              {t.tier > 0 && <span className="text-xs text-ink-dim">one-time · 30 days</span>}
                            </div>
                          </div>
                          <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${t.tier === 10 ? "bg-signal text-white" : "bg-surface text-ink-dim"}`}>
                            {active ? "Selected" : t.tag}
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-[13px] text-ink-dim">
                          {t.perks.map((perk) => (
                            <li key={perk} className="flex gap-2">
                              <span className="text-signal" aria-hidden>✓</span>
                              <span>{withLaunchTime(perk)}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-auto pt-2 border-t border-hairline text-xs font-medium text-ink">{t.note}</div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {directoryPaused && !isEmbeddedMode && <p role="status" className="rounded-xl border border-hairline bg-surface p-4 text-sm">{pausedMessage}</p>}
            {directoryAccess && !isEmbeddedMode && (!isEditMode || editTarget?.status === "DRAFT") && (
              <fieldset className="rounded-xl border border-hairline bg-card p-4 sm:p-6 space-y-3 font-sans">
                <h2 className="font-semibold">Add manual directory submissions</h2>
                <p className="text-sm text-ink-dim">{directoryAdmin ? "Complimentary for admins." : directoryTest ? "Test checkout only. No real charge." : "One-time payment."} Includes live tracking and screenshot proof. Review your listing and confirm this separate order after your launch is queued.</p>
                <div className="grid sm:grid-cols-3 gap-2">
                  {[{ quantity: 0, price: 0, days: 0 }, ...packages].map(({ quantity, price, days }) => (
                    <label key={quantity} className={`flex items-center gap-2 text-sm border rounded-lg p-3 cursor-pointer ${directoryCount === quantity ? "border-signal bg-signal/5" : "border-hairline"}`}>
                      <input type="radio" name="directoryCount" value={quantity} checked={directoryCount === quantity} onChange={() => setDirectoryCount(quantity)} />
                      {quantity ? `${quantity} submissions · $${directoryAdmin ? 0 : price} · within ${days} business days` : "No add-on"}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {/* Free launch requirements — badge + 3 upvotes */}
            {needsFreeGate && (
              <FreeLaunchPanel websiteUrl={formData.websiteUrl} onQualifiedChange={handleFreeQualified} />
            )}

            {/* Submit Action Bar */}
            <div id="submit-action" className="space-y-4 p-4 sm:p-6 border border-hairline bg-surface/50 max-w-full overflow-hidden box-border">
              <div className="text-xs text-ink-dim w-full space-y-3">
                <p>
                  {isEditMode
                    ? "Update and save your live product details instantly."
                    : launchTier === 10
                    ? "Your product appears in BOTH the Featured ticker and the Spotlight rail as soon as checkout completes, linking to your website, for 30 days."
                    : launchTier === 5
                    ? "Your product appears in the Featured ticker on every page as soon as checkout completes, linking to your website, for 30 days."
                    : withLaunchTime("Free launch: once your badge is verified and you've upvoted 3 launches, your product joins the daily free release queue (6:00 AM IST).")}
                </p>
                {!isEditMode && (
                  <p className="flex items-start gap-2 p-3 border border-signal/30 bg-signal/5 text-ink leading-relaxed">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-signal shrink-0" aria-hidden />
                    <span>{withLaunchTime(MANUAL_REVIEW_NOTICE)}</span>
                  </p>
                )}
                
                {/* Authorization & Ownership Confirmation Checkbox — Only required for NEW product submissions */}
                {!isEmbeddedMode && (
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs text-ink text-left select-none pt-2.5 border-t border-hairline">
                    <input
                      type="checkbox"
                      checked={isAuthorizedConfirmed}
                      onChange={(e) => setIsAuthorizedConfirmed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-signal bg-void border border-hairline rounded-none shrink-0 cursor-pointer"
                      required
                    />
                    <span className="leading-relaxed">
                      I confirm that I am authorized to submit this product and that I am the owner or official representative of <strong className="text-ink font-bold">{formData.name || "this product"}</strong>.
                    </span>
                  </label>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-end gap-3 w-full pt-1">
                {!isEmbeddedMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("preview");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 border border-hairline bg-surface hover:bg-raised text-ink text-xs font-bold uppercase transition-colors cursor-pointer text-center justify-center flex items-center shrink-0"
                  >
                    Inspect Live 360° Preview ↗
                  </button>
                )}
                {!isEditMode && !onSaveProduct && !isEmbeddedMode && (
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={isSubmitting || isSavingDraft}
                    className={`w-full sm:w-auto px-5 py-2.5 text-xs font-bold uppercase transition-colors flex items-center justify-center gap-2 shrink-0 border ${
                      isSavingDraft
                        ? "border-hairline bg-surface text-ink-dim cursor-wait"
                        : "border-hairline bg-surface text-ink hover:border-signal/60 hover:text-signal cursor-pointer"
                    }`}
                  >
                    {isSavingDraft ? (
                      <>
                        <svg className="animate-spin w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        <span>Saving Draft…</span>
                      </>
                    ) : (
                      <span>Save as Draft</span>
                    )}
                  </button>
                )}
                {editTarget?.kind === "submission" && editTarget?.status === "DRAFT" && (
                  <button
                    type="button"
                    onClick={handleUpdateDraft}
                    disabled={isSubmitting || isUpdatingDraft}
                    className={`w-full sm:w-auto px-5 py-2.5 text-xs font-bold uppercase transition-colors flex items-center justify-center gap-2 shrink-0 border ${
                      isUpdatingDraft
                        ? "border-hairline bg-surface text-ink-dim cursor-wait"
                        : "border-signal/60 bg-surface text-signal hover:bg-signal/10 cursor-pointer"
                    }`}
                    title="Save your changes to the draft without publishing it to the queue"
                  >
                    {isUpdatingDraft ? (
                      <>
                        <svg className="animate-spin w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        <span>Updating Draft…</span>
                      </>
                    ) : (
                      <span>↻ Update Draft</span>
                    )}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting || (!isEmbeddedMode && !isAuthorizedConfirmed) || freeLocked}
                  className={`w-full sm:w-auto px-6 py-2.5 text-xs font-bold uppercase transition-all flex items-center justify-center gap-2 shrink-0 active:scale-[0.99] ${
                    isSubmitting
                      ? "bg-signal text-void opacity-95 cursor-wait"
                      : !freeLocked && (isEmbeddedMode || isAuthorizedConfirmed)
                      ? launchTier === 10
                        ? "bg-[#38BDF8] text-void hover:bg-[#38BDF8]/90 cursor-pointer shadow-md font-bold"
                        : "bg-signal text-void hover:bg-signal/90 cursor-pointer shadow-sm font-bold"
                      : "bg-surface text-ink-faint border border-hairline cursor-not-allowed opacity-60"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin w-4 h-4 text-void shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      <span>{isEditMode ? "Saving Updates..." : "Dispatching Shipment..."}</span>
                    </>
                  ) : (
                    <>
                      <PixelatedShipmentBox className="w-4 h-4 text-current shrink-0" />
                      <span>
                        {editTarget?.kind === "submission" && editTarget?.status === "DRAFT"
                          ? launchTier === 10
                            ? "Launch Draft ($10 Spotlight) →"
                            : launchTier === 5
                            ? "Launch Draft ($5 Featured) →"
                            : freeLocked
                            ? "Complete the 2 free-launch steps above"
                            : "Launch Draft to Queue →"
                          : freeLocked
                          ? "Complete the 2 free-launch steps above"
                          : isEditMode
                          ? "Save Product Updates →"
                          : launchTier === 10
                          ? "Proceed with $10 Spotlight Launch →"
                          : launchTier === 5
                          ? "Proceed with $5 Featured Launch →"
                          : "Submit Free Product Shipment →"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {!submitted && activeTab === "preview" && (
          /* Live 360° Product Page Preview */
          <div className="space-y-6 border border-signal/40 p-4 sm:p-8 bg-surface/20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div className="text-xs font-bold text-signal uppercase tracking-wider flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
                <span>LIVE 360° PRODUCT PAGE PREVIEW</span>
              </div>
              <button
                onClick={() => {
                  setActiveTab("builder");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="text-xs text-ink-dim hover:text-ink underline cursor-pointer"
              >
                ← Return to Form Builder
              </button>
            </div>

            {/* Simulated Live Product Hero */}
            <div className="border border-hairline bg-surface/40 p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                <div className="w-16 h-16 bg-surface border border-hairline flex items-center justify-center font-mono text-xl font-bold text-ink shrink-0 overflow-hidden relative">
                  {thumbnailAvif ? (
                    <img width="64" height="64"
                      src={thumbnailAvif}
                      alt="Product AVIF Thumbnail"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    formData.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="space-y-1 w-full min-w-0">
                  <h1 className="text-xl sm:text-2xl font-bold text-ink break-words">{formData.name || "Product Name"}</h1>
                  <p className="text-xs text-ink-dim max-w-xl break-words">{formData.tagline || "Tagline will appear here"}</p>
                  <div className="text-[11px] text-ink-faint flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                    <span>Category: {formData.category}</span>
                    <span>·</span>
                    <span>Maker: {formData.makerName} ({formData.makerHandle})</span>
                    <span>·</span>
                    <span className="text-signal font-bold">{formData.revenue}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Preview Full-Width Video Demo */}
            {formData.videoUrl && (
              <div className="border border-hairline bg-surface/30 p-4 sm:p-6 space-y-3">
                <div className="flex items-center justify-between border-b border-hairline pb-2">
                  <h2 className="font-mono text-xs sm:text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-signal" />
                    <span>Product Video Demo &amp; Walkthrough</span>
                  </h2>
                  <span className="text-[10px] font-mono text-signal">FULL-WIDTH EMBED ↗</span>
                </div>
                <div className="overflow-hidden rounded-lg border border-hairline bg-black">
                  {(() => {
                    const url = formData.videoUrl.trim();
                    const iframeCls = "w-full aspect-video rounded-lg border-0";

                    // YouTube (watch / youtu.be / shorts / embed)
                    const ytMatch = url.match(
                      /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/,
                    );
                    if (ytMatch) {
                      return (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${ytMatch[1]}`}
                          title="Product Video Demo"
                          className={iframeCls}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      );
                    }

                    // Loom
                    const loomMatch = url.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]+)/);
                    if (loomMatch) {
                      return (
                        <iframe
                          src={`https://www.loom.com/embed/${loomMatch[1]}`}
                          title="Product Video Walkthrough"
                          className={iframeCls}
                          allowFullScreen
                        />
                      );
                    }

                    // Vimeo
                    const vimeoMatch = url.match(
                      /vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)/,
                    );
                    if (vimeoMatch) {
                      return (
                        <iframe
                          src={`https://player.vimeo.com/video/${vimeoMatch[1]}`}
                          title="Product Video Demo"
                          className={iframeCls}
                          allowFullScreen
                        />
                      );
                    }

                    // Google Drive — accepts /file/d/<id>/... or open?id=<id>
                    const driveMatch =
                      url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{20,})/) ||
                      url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{20,})/) ||
                      url.match(/drive\.google\.com\/uc\?(?:export=[a-z]+&)?id=([a-zA-Z0-9_-]{20,})/);
                    if (driveMatch) {
                      return (
                        <iframe
                          src={`https://drive.google.com/file/d/${driveMatch[1]}/preview`}
                          title="Product Video Demo (Google Drive)"
                          className={iframeCls}
                          allow="autoplay; encrypted-media"
                          allowFullScreen
                        />
                      );
                    }

                    // X / Twitter — no true iframe embed, use the platform's video-embed page
                    const xMatch = url.match(
                      /(?:twitter\.com|x\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/,
                    );
                    if (xMatch) {
                      return (
                        <iframe
                          src={`https://platform.twitter.com/embed/Tweet.html?id=${xMatch[2]}&theme=dark`}
                          title="Product Video Demo (X)"
                          className={iframeCls}
                          allow="autoplay; encrypted-media"
                          allowFullScreen
                        />
                      );
                    }

                    // TikTok
                    const tiktokMatch = url.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/);
                    if (tiktokMatch) {
                      return (
                        <iframe
                          src={`https://www.tiktok.com/player/v1/${tiktokMatch[1]}`}
                          title="Product Video Demo (TikTok)"
                          className={iframeCls}
                          allow="autoplay; encrypted-media; fullscreen"
                          allowFullScreen
                        />
                      );
                    }

                    // Instagram reel / post
                    const igMatch = url.match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/);
                    if (igMatch) {
                      return (
                        <iframe
                          src={`https://www.instagram.com/p/${igMatch[1]}/embed`}
                          title="Product Video Demo (Instagram)"
                          className={iframeCls}
                          allow="autoplay; encrypted-media"
                          allowFullScreen
                        />
                      );
                    }

                    // Streamable
                    const streamMatch = url.match(/streamable\.com\/(?:e\/)?([a-zA-Z0-9]+)/);
                    if (streamMatch) {
                      return (
                        <iframe
                          src={`https://streamable.com/e/${streamMatch[1]}`}
                          title="Product Video Demo (Streamable)"
                          className={iframeCls}
                          allow="autoplay; encrypted-media"
                          allowFullScreen
                        />
                      );
                    }

                    // Dropbox — swap ?dl=0 for raw=1 so the <video> tag can stream it
                    const dropboxMatch = url.match(/dropbox\.com\/(?:s|scl\/fi)\/[^\s]+/);
                    if (dropboxMatch) {
                      const raw = url.replace(/[?&]dl=\d/, "").replace(/([?&])$/, "") + (url.includes("?") ? "&" : "?") + "raw=1";
                      return (
                        <video
                          src={raw}
                          controls
                          className="w-full aspect-video rounded-lg object-contain bg-black"
                        />
                      );
                    }

                    // Direct file link (.mp4 / .webm / .mov / .m4v)
                    if (/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(url)) {
                      return (
                        <video
                          src={url}
                          controls
                          className="w-full aspect-video rounded-lg object-contain bg-black"
                        />
                      );
                    }

                    // Unknown host — full-width poster card so the founder still sees
                    // something in the preview, with a one-click open in new tab.
                    return (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-full aspect-video bg-gradient-to-br from-surface to-black text-ink hover:text-signal transition-colors group"
                      >
                        <div className="text-center space-y-2 px-6">
                          <div className="text-4xl font-mono text-signal">▶</div>
                          <div className="text-xs font-mono uppercase tracking-widest text-ink-dim">
                            Video hosted on an unrecognized platform
                          </div>
                          <div className="text-[11px] font-mono text-ink-faint break-all max-w-lg mx-auto">
                            {url}
                          </div>
                          <div className="text-[11px] font-mono uppercase tracking-widest text-signal group-hover:underline">
                            Open in new tab ↗
                          </div>
                        </div>
                      </a>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* 360° Intelligence Suite Vertical Continuous Preview */}
            <div className="space-y-6">
              {/* SECTION 01: OVERVIEW & PITCH */}
              <div className="border border-hairline bg-surface/30 p-6 space-y-4 font-mono text-xs">
                <div className="border-b border-hairline pb-2 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
                    01. Overview & Pitch Details
                  </h2>
                  <span className="text-[10px] text-ink-faint">SECTION 01 / 05</span>
                </div>

                <div className="space-y-4 leading-relaxed">
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-ink uppercase">Executive Pitch Summary</h3>
                    <div className="space-y-3 text-ink-dim leading-relaxed font-mono text-xs whitespace-pre-line">
                      {formData.overviewPitch ? (
                        formData.overviewPitch.split(/\n\s*\n/).map((para, idx) => (
                          <p key={idx} className="leading-relaxed">
                            {para.trim()}
                          </p>
                        ))
                      ) : (
                        <p className="italic text-ink-faint">No Executive Pitch Summary provided.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-hairline">
                    <h3 className="font-bold text-ink uppercase">Core Value Propositions</h3>
                    <ul className="space-y-1 text-ink-dim">
                      {features.filter(Boolean).map((f, i) => (
                        <li key={i}>· {f}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Uploaded Product Screenshots Gallery */}
                  {galleryAvif.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-hairline">
                      <h3 className="font-bold text-ink uppercase flex items-center justify-between">
                        <span>Product Screenshots & UI Previews</span>
                        <span className="text-[10px] text-emerald-500 font-mono font-normal font-bold">
                          {galleryAvif.length} IMAGE(S) · AUTO-CONVERTED TO .AVIF
                        </span>
                      </h3>
                      {galleryAvif.length === 1 ? (
                        // Single image → full-width hero display so the founder's
                        // one screenshot lands the way it would on the live page.
                        <div className="border border-hairline bg-surface overflow-hidden relative">
                          <img
                            src={galleryAvif[0]}
                            alt="Product screenshot"
                            className="w-full h-auto max-h-[720px] object-contain bg-black"
                          />
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/80 text-white text-[9px] font-mono">
                            .AVIF · FULL-WIDTH
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {galleryAvif.map((imgUrl, idx) => (
                            <div key={idx} className="border border-hairline bg-surface h-32 overflow-hidden relative">
                              <img width="64" height="64" src={imgUrl} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-black/80 text-white text-[9px] font-mono">
                                .AVIF
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {formData.targetAudience && (
                    <div className="space-y-1.5 pt-2 border-t border-hairline">
                      <h3 className="font-bold text-ink uppercase">Target Audience & ICP</h3>
                      <div className="space-y-2 text-ink-dim leading-relaxed whitespace-pre-line">
                        {formData.targetAudience.split(/\n\s*\n/).map((para, idx) => (
                          <p key={idx} className="leading-relaxed">
                            {para.trim()}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {pricingTiers.filter((t) => t.name || t.price || t.specs).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-hairline">
                      {pricingTiers.filter((t) => t.name || t.price || t.specs).map((tier, i) => (
                        <div
                          key={i}
                          className={`p-3 space-y-1 ${i === 1 ? "border border-ink bg-surface/50" : "border border-hairline bg-surface/20"}`}
                        >
                          <h4 className={`font-bold uppercase text-[10px] ${i === 1 ? "text-signal" : "text-ink"}`}>
                            {tier.name || `Tier ${i + 1}`}
                          </h4>
                          {tier.price && (
                            <p className={`font-bold text-sm ${i === 1 ? "text-signal" : "text-ink"}`}>{tier.price}</p>
                          )}
                          <p className="text-ink-dim text-[11px]">{tier.specs}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {!isStepSkipped(3) && (
              <div className="border border-hairline bg-surface/30 p-6 space-y-4 font-mono text-xs">
                <div className="border-b border-hairline pb-2 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
                    02. Architecture & Specs
                  </h2>
                  <span className="text-[10px] text-ink-faint">SECTION 02 / 05</span>
                </div>

                <div className="space-y-4 leading-relaxed">
                  {formData.techStack ? (
                    <div className="space-y-2">
                      <h3 className="font-bold text-ink uppercase">Primary Tech Stack</h3>
                      <div className="flex gap-2 flex-wrap">
                        {formData.techStack
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                          .map((tech, i) => (
                            <span key={i} className="px-2 py-0.5 border border-hairline bg-surface text-ink font-bold">
                              {tech}
                            </span>
                          ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-hairline">
                    <div>
                      <h4 className="font-bold text-ink uppercase text-[11px]">Infrastructure & Mesh</h4>
                      <p className="text-ink-dim mt-0.5">{formData.infraHosting || "Distributed Cloud Multi-Region"}</p>
                    </div>
                    <div>
                      <h4 className="font-bold text-ink uppercase text-[11px]">Security & Compliance</h4>
                      <p className="text-ink-dim mt-0.5">{formData.securityStandards || "SOC2 Type II & Passkey Auth"}</p>
                    </div>
                  </div>

                  {formData.githubUrl && (
                    <div className="pt-2 border-t border-hairline">
                      <h4 className="font-bold text-ink uppercase text-[11px]">Source Code Repository</h4>
                      <p className="text-signal font-mono text-[11px] mt-0.5">{formData.githubUrl}</p>
                    </div>
                  )}

                  {formData.apiUrl && (
                    <div className="pt-2 border-t border-hairline">
                      <h4 className="font-bold text-ink uppercase text-[11px]">Open API Endpoint</h4>
                      <p className="text-signal font-mono text-[11px] mt-0.5">{formData.apiUrl}</p>
                    </div>
                  )}
                </div>
              </div>
              )}

              {!isStepSkipped(4) && (
              <div className="border border-hairline bg-surface/30 p-6 space-y-4 font-mono text-xs">
                <div className="border-b border-hairline pb-2 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
                    03. Founder Story & Manifesto
                  </h2>
                  <span className="text-[10px] text-ink-faint">SECTION 03 / 05</span>
                </div>

                <div className="space-y-4 leading-relaxed">
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-ink uppercase">Origin Story</h3>
                    <div className="space-y-2 text-ink-dim leading-relaxed whitespace-pre-line">
                      {formData.originStory ? (
                        formData.originStory.split(/\n\s*\n/).map((para, idx) => (
                          <p key={idx} className="leading-relaxed">
                            {para.trim()}
                          </p>
                        ))
                      ) : (
                        <p className="italic text-ink-faint">No Origin Story provided.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-hairline">
                    <h3 className="font-bold text-ink uppercase">Maker Thesis</h3>
                    <div className="space-y-2 text-ink-dim leading-relaxed italic whitespace-pre-line">
                      {formData.makerThesis ? (
                        formData.makerThesis.split(/\n\s*\n/).map((para, idx) => (
                          <p key={idx} className="leading-relaxed">
                            &ldquo;{para.trim()}&rdquo;
                          </p>
                        ))
                      ) : (
                        <p className="italic text-ink-faint">No Maker Thesis provided.</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-hairline text-ink-faint">
                    <span>Maker Attribution: </span>
                    <strong className="text-ink">{formData.makerName}</strong> ({formData.makerHandle})
                  </div>
                </div>
              </div>
              )}

              {!isStepSkipped(5) && (
              <div className="border border-hairline bg-surface/30 p-6 space-y-4 font-mono text-xs">
                <div className="border-b border-hairline pb-2 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
                    04. Changelog & Roadmap
                  </h2>
                  <span className="text-[10px] text-ink-faint">SECTION 04 / 05</span>
                </div>

                <div className="space-y-4 leading-relaxed">
                  <div className="p-3 border border-hairline bg-surface/50 space-y-1">
                    <div className="flex items-center justify-between text-ink font-bold">
                      <h4 className="font-bold text-signal uppercase text-[11px]">{formData.latestVersion || "v1.0.0 Initial Release"}</h4>
                      <span className="text-[10px] text-signal uppercase font-bold">LATEST DEPLOYMENT</span>
                    </div>
                    <p className="text-ink-dim">{formData.latestChangelog}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-hairline">
                    <div className="p-3 border border-hairline bg-void/50 space-y-1">
                      <h4 className="font-bold text-ink uppercase text-[11px]">Q3 2026 Milestone</h4>
                      <p className="text-ink-dim">{formData.roadmapQ3 || "Global Read Replicas"}</p>
                    </div>
                    <div className="p-3 border border-hairline bg-void/50 space-y-1">
                      <h4 className="font-bold text-ink uppercase text-[11px]">Q4 2026 Milestone</h4>
                      <p className="text-ink-dim">{formData.roadmapQ4 || "Autonomous Agent Swarms"}</p>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {!isStepSkipped(7) && (
              <div className="border border-hairline bg-surface/30 p-6 space-y-4 font-mono text-xs">
                <div className="border-b border-hairline pb-2 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink uppercase tracking-wider">
                    05. FAQ & Support
                  </h2>
                  <span className="text-[10px] text-ink-faint">SECTION 05 / 05</span>
                </div>

                <div className="space-y-4 leading-relaxed">
                  <div className="space-y-3">
                    {faqs.filter((f) => f.q || f.a).map((faq, i) => (
                      <div key={i} className={`space-y-1 ${i > 0 ? "pt-2 border-t border-hairline" : ""}`}>
                        <h4 className="font-bold text-ink uppercase">Q: {faq.q || <span className="text-ink-faint italic normal-case font-normal">No question set</span>}</h4>
                        <p className="text-ink-dim pl-3 border-l-2 border-hairline">{faq.a || <span className="text-ink-faint italic">No answer set</span>}</p>
                      </div>
                    ))}
                    {faqs.filter((f) => f.q || f.a).length === 0 && (
                      <p className="text-ink-faint text-xs italic">No FAQ entries added yet.</p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-hairline text-ink-faint">
                    <span>Support Contact: </span>
                    <a href={`mailto:${formData.supportEmail}`} className="text-signal underline font-bold">
                      {formData.supportEmail}
                    </a>
                  </div>
                </div>
              </div>
              )}
            </div>

            <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-end gap-2 w-full">
              {!isEditMode && !onSaveProduct && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSubmitting || isSavingDraft}
                  className={`w-full sm:w-auto px-5 py-3 text-xs font-bold uppercase transition-all flex items-center justify-center gap-2 shrink-0 border ${
                    isSavingDraft
                      ? "border-hairline bg-surface text-ink-dim cursor-wait"
                      : "border-hairline bg-surface text-ink hover:border-signal/60 hover:text-signal cursor-pointer"
                  }`}
                >
                  {isSavingDraft ? (
                    <>
                      <svg className="animate-spin w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      <span>Saving Draft…</span>
                    </>
                  ) : (
                    <span>Save as Draft</span>
                  )}
                </button>
              )}
              {editTarget?.kind === "submission" && editTarget?.status === "DRAFT" && (
                <button
                  type="button"
                  onClick={handleUpdateDraft}
                  disabled={isSubmitting || isUpdatingDraft}
                  className={`w-full sm:w-auto px-5 py-3 text-xs font-bold uppercase transition-all flex items-center justify-center gap-2 shrink-0 border ${
                    isUpdatingDraft
                      ? "border-hairline bg-surface text-ink-dim cursor-wait"
                      : "border-signal/60 bg-surface text-signal hover:bg-signal/10 cursor-pointer"
                  }`}
                  title="Save your changes to the draft without publishing it"
                >
                  {isUpdatingDraft ? (
                    <>
                      <svg className="animate-spin w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      <span>Updating Draft…</span>
                    </>
                  ) : (
                    <span>↻ Update Draft</span>
                  )}
                </button>
              )}
              <button
                onClick={handleSubmit}
                disabled={isSubmitting || isSavingDraft}
                className={`w-full sm:w-auto px-6 sm:px-8 py-3 text-xs font-bold uppercase transition-all flex items-center justify-center gap-2 shrink-0 active:scale-[0.99] ${
                  isSubmitting
                    ? "bg-signal text-void opacity-95 cursor-wait"
                    : "bg-signal text-void hover:bg-signal/90 cursor-pointer"
                }`}
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin w-4 h-4 text-void shrink-0" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>{isEditMode ? "Saving Updates..." : "Dispatching Shipment..."}</span>
                  </>
                ) : (
                  <>
                    <PixelatedShipmentBox className="w-4 h-4 text-void shrink-0" />
                    <span>{isEditMode ? "Save Product Updates →" : "Confirm & Submit Launch"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ─── LIVE SHIPMENT SUBMISSION ANIMATION OVERLAY ─── */}
        {isSubmitting && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 font-mono animate-in fade-in duration-200">
            <div className="bg-void border-2 border-signal max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl relative">
              {submissionError || submissionConflict ? (
                <>
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-hairline pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-signal" />
                      <span className="text-xs font-bold text-signal uppercase tracking-wider">
                        {submissionConflict?.type === "existing_product"
                          ? "PRODUCT ALREADY LAUNCHED"
                          : submissionConflict?.type === "existing_submission"
                            ? "LAUNCH ALREADY QUEUED"
                            : "SUBMISSION BLOCKED"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitting(false);
                        setSubmissionError(null);
                        setSubmissionConflict(null);
                      }}
                      className="text-xs text-ink-dim hover:text-ink border border-hairline px-2 py-0.5 uppercase tracking-wider transition-colors hover:border-signal"
                    >
                      ✕ Close
                    </button>
                  </div>

                  {/* Visual Icon / Conflict Detail */}
                  <div className="py-2 flex flex-col items-center justify-center space-y-4 text-center">
                    <div className="w-16 h-16 bg-surface border-2 border-signal flex items-center justify-center relative shadow-lg">
                      <LaunchFeedLogo size={32} />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold text-ink uppercase tracking-wide">
                        {submissionConflict?.productName || formData.name || "Product"}
                      </h3>
                      <p className="text-xs text-ink-dim max-w-md mx-auto leading-relaxed">
                        {submissionError}
                      </p>
                    </div>
                  </div>

                  {/* Conflict Action: Already Existing Product Link */}
                  {submissionConflict?.productUrl && (
                    <div className="bg-surface/60 border border-signal/40 p-4 space-y-2 text-center">
                      <div className="text-[11px] text-ink-dim uppercase tracking-wider">
                        This product is live on The Launch Feed:
                      </div>
                      <Link
                        href={submissionConflict.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-signal text-void font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity w-full shadow-md"
                      >
                        <span>View Launched Product Page →</span>
                      </Link>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitting(false);
                        setSubmissionError(null);
                        setSubmissionConflict(null);
                      }}
                      className="w-full py-2.5 bg-surface border border-hairline hover:border-ink/40 text-ink text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      ← Back to Form & Edit URL
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-hairline pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-signal animate-ping" />
                      <span className="text-xs font-bold text-signal uppercase tracking-wider">
                        {isEditMode ? "SYNCING PRODUCT UPDATES" : "DISPATCHING PRODUCT SHIPMENT"}
                      </span>
                    </div>
                    <span className="text-[10px] text-ink-dim font-mono animate-pulse">
                      BROADCASTING...
                    </span>
                  </div>

                  {/* Visual Icon / Radar Pulse */}
                  <div className="py-4 flex flex-col items-center justify-center space-y-4">
                    <div className="relative flex items-center justify-center">
                      <div className="w-20 h-20 rounded-full border border-signal/30 animate-ping absolute" />
                      <div className="w-16 h-16 bg-surface border border-signal flex items-center justify-center relative shadow-lg">
                        <LaunchFeedLogo size={32} />
                      </div>
                    </div>
                    <div className="text-center space-y-1">
                      <h3 className="text-sm font-bold text-ink uppercase tracking-wide">
                        {formData.name || "Product"}
                      </h3>
                      <p className="text-xs text-ink-dim">
                        {isEditMode ? "Applying updates to live database..." : "Publishing to The Launch Feed queue..."}
                      </p>
                    </div>
                  </div>

                  {/* Stepped Progress Checklist */}
                  <div className="space-y-2.5 border border-hairline bg-surface/40 p-3.5 text-xs text-ink-dim">
                    <div className="flex items-center gap-2 text-ink font-bold">
                      <span className="text-signal font-bold">✔</span>
                      <span>Optimizing metadata & AVIF media pipeline</span>
                    </div>
                    <div className="flex items-center gap-2 text-ink font-bold">
                      <span className="text-signal font-bold">✔</span>
                      <span>Generating tamper-proof slug & category links</span>
                    </div>
                    <div className="flex items-center gap-2 text-signal font-bold animate-pulse">
                      <span>●</span>
                      <span>Transacting with Neon Postgres & launch queue...</span>
                    </div>
                  </div>

                  {/* High-Tech Segmented Loading Bar */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full bg-surface border border-hairline overflow-hidden">
                      <div className="h-full bg-signal w-full animate-pulse transition-all" />
                    </div>
                    <div className="flex justify-between text-[10px] text-ink-dim">
                      <span>STAGE: INGESTION</span>
                      <span>SUB-SECOND TELEMETRY</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
  );

  if (isEmbeddedMode) {
    return formContent;
  }

  return (
    <MainLayoutShell leftSidebar={isFreshVisit ? <AutofillStartRail /> : progressSidebar}>
      {formContent}
      {footer && !submitted && <div className="mt-8">{footer}</div>}
    </MainLayoutShell>
  );
}
