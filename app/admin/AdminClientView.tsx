"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import dynamic from "next/dynamic";
import "./admin.css";
import { LaunchFeedLogo } from "@/components/ui/LaunchFeedLogo";
import { LaunchFeedLoader } from "@/components/ui/LaunchFeedLoader";
import {
  getStoredSession,
  logoutSession,
  slugify,
  UserSession,
  applyTheme,
  getActiveTheme,
  ThemeMode,
} from "@/app/data";
import { founderPath } from "@/lib/founder-links";
import SchedulerPanel from "./SchedulerPanel";

// Types shared across the admin tabs — populated from /api/admin/summary.
type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  votes: number;
  maker: string;
  makerName: string;
  category: string;
};
type AdminUser = {
  id: string;
  name: string;
  username: string;
  handle: string;
  email: string;
  role: string;
  avatar: string;
  image?: string | null;
  productCount: number;
  voteCount: number;
};

// Fallback empty arrays used before /api/admin/summary responds.
const ALL_PRODUCTS: AdminProduct[] = [];
import { listMyProducts, type MyProduct } from "@/app/actions/profile";
import { TEMPLATES, getTemplate, EmailTemplateId, TemplateVars } from "./emailTemplates";
import SubmissionTimer from "@/app/components/SubmissionTimer";
import SubmissionPreview, { imageSrc, launchTierInfo, type AdminSubmission } from "./SubmissionPreview";
import ThemedSelect from "./ThemedSelect";
import * as ui from "./ui";
import {
  listSubmissions,
  updateSchedule,
  publishSubmissionNow,
  publishAllScheduledSubmissions,
  rejectSubmission,
  deleteSubmission,
  getDefaultLeadHours,
  setDefaultLeadHours,
} from "@/app/actions/submissions";
import {
  listCategories,
  addCategory,
  removeCategory,
} from "@/app/actions/categories";
import {
  listSlots,
  addCustomSlot,
  updateSlot,
  removeCustomSlot,
  reorderSlot,
  UISlot,
} from "@/app/actions/slots";
import {
  sendOne,
  broadcastToAllUsers,
  listEmailLog,
} from "@/app/actions/emails";
import {
  listAutomationRules,
  setAutomationEnabled,
} from "@/app/actions/automation";
import {
  listFlaggedComments,
  dismissFlags,
  deleteFlaggedComment,
} from "@/app/actions/comments";
import {
  getDatabaseStatus,
  purgeAllSeedData,
  unpublishAllProductsFromFeeds,
  publishAllArchivedProductsToFeeds,
  toggleSectionDelist,
  delistAllSections,
  restoreAllSections,
  DatabaseStatus,
} from "@/app/actions/seed";
import {
  getAdminUsersAction,
  setUserBanAction,
  updateUserRoleAction,
  updateUserProfileAdminAction,
  createUserAdminAction,
  deleteUserAdminAction,
  type AdminUserData,
} from "@/app/actions/adminUsers";
import { ALL_SECTIONS } from "@/lib/sections";
const BroadcastTab = dynamic(() => import("./BroadcastTab"), { loading: () => <TabLoader label="Loading tools…" /> });
import OrderDashboard, { type DirectoryCatalog } from "@/app/directory-orders/OrderDashboard";
const DirectoryEmbedsTab = dynamic(() => import("./DirectoryEmbedsTab"), { loading: () => <TabLoader label="Loading tools…" /> });
const IndexingTab = dynamic(() => import("./IndexingTab"), { loading: () => <TabLoader label="Loading tools…" /> });
const OutreachTab = dynamic(() => import("./OutreachTab"), { loading: () => <TabLoader label="Loading tools…" /> });
import {
  getAdminRevenueData,
  type AdminRevenueData,
} from "@/app/actions/revenue";

/* ─────────────────────────── types ─────────────────────────── */

type Tab =
  | "overview"
  | "products"
  | "users"
  | "submissions"
  | "broadcast"
  | "revenue"
  | "featured"
  | "categories"
  | "orders"
  | "embeds"
  | "indexing"
  | "outreach"
  | "moderation"
  | "founder"
  | "emails"
  | "automation"
  | "seed";

function TabIcon({ id, className = "w-4 h-4 shrink-0" }: { id: Tab; className?: string }) {
  switch (id) {
    case "broadcast":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
          <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
          <circle cx="12" cy="12" r="2" />
          <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
          <path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1" />
        </svg>
      );
    case "overview":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      );
    case "revenue":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v10M9.5 9.5c0-.83.67-1.5 2.5-1.5s2.5.67 2.5 1.5c0 2-5 1.5-5 3.5 0 .83.67 1.5 2.5 1.5s2.5-.67 2.5-1.5" />
        </svg>
      );
    case "products":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m7.5 4.27 9 5.15M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
        </svg>
      );
    case "submissions":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      );
    case "users":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "moderation":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      );
    case "featured":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case "categories":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
          <line x1="7" y1="7" x2="7.01" y2="7" />
        </svg>
      );
    case "orders":
      return <svg className={className} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M8 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M8 3h8v4H8zM8 14l3 3 5-6" />
      </svg>;
    case "embeds":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    case "indexing":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
    case "outreach":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <polyline points="16 11 18 13 22 9" />
        </svg>
      );
    case "founder":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.45 1-1 1H7" />
          <path d="M14 14.66V17c0 .55.45 1 1 1h2" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case "emails":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
    case "automation":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case "seed":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
          <path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" />
        </svg>
      );
  }
}

const TABS: {
  id: Tab;
  label: string;
  group: "monitor" | "manage" | "comms" | "founder" | "system";
  desc: string;
}[] = [
  { id: "overview", label: "Overview", group: "monitor", desc: "Launch activity, directory work and community engagement." },
  { id: "orders", label: "Directory orders", group: "monitor", desc: "Manage intake, match directories and attach proof for each submission." },
  { id: "revenue", label: "Revenue", group: "monitor", desc: "Payments, placements and verified maker revenue." },
  { id: "products", label: "Products", group: "manage", desc: "Every live product in the catalog." },
  { id: "submissions", label: "Submissions", group: "manage", desc: "Review new launches before they go live. Open a preview to see everything the maker submitted." },
  { id: "users", label: "Users", group: "manage", desc: "Accounts, roles and maker profiles." },
  { id: "moderation", label: "Moderation", group: "manage", desc: "Flagged comments awaiting a decision." },
  { id: "featured", label: "Featured & Rotating", group: "manage", desc: "Paid and custom spotlight placements." },
  { id: "categories", label: "Categories", group: "manage", desc: "The taxonomy products are filed under." },
  { id: "embeds", label: "Directory Embeds", group: "manage", desc: "Badge embeds found on maker sites." },
  { id: "indexing", label: "Web Indexing", group: "manage", desc: "Search-engine submission status and history." },
  { id: "outreach", label: "Directory Outreach", group: "manage", desc: "Founder leads crawled from other directories." },
  { id: "founder", label: "Founder mode", group: "founder", desc: "Your own products, as a maker sees them." },
  { id: "broadcast", label: "Social Broadcast", group: "comms", desc: "Automatic launch posts to social channels." },
  { id: "emails", label: "Compose email", group: "comms", desc: "Preview templates and send one-off or broadcast emails." },
  { id: "automation", label: "Automation", group: "comms", desc: "Turn automatic emails on or off per template." },
  { id: "seed", label: "Seed Data", group: "system", desc: "Demo data and bulk visibility switches." },
];

const GROUP_LABEL: Record<string, string> = {
  monitor: "Workspace",
  manage: "Manage",
  comms: "Communications",
  founder: "Founder",
  system: "System",
};

/* ─────────────────────────── shell ─────────────────────────── */

function parseTabFromLocation(): Tab {
  if (typeof window === "undefined") return "overview";
  const hash = window.location.hash.replace(/^#/, "").toLowerCase();
  const searchTab = new URLSearchParams(window.location.search).get("tab")?.toLowerCase();
  const validTabs = TABS.map((t) => t.id as string);
  if (hash && validTabs.includes(hash)) return hash as Tab;
  if (searchTab && validTabs.includes(searchTab)) return searchTab as Tab;
  return "overview";
}

export default function AdminClientView({ adminId, directoryCatalog }: { adminId: string | null; directoryCatalog: DirectoryCatalog }) {
  const [session, setSession] = useState<UserSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [query, setQuery] = useState("");
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [queues, setQueues] = useState<{ submissions: number; orders: number }>();
  const finder = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState("");
  const matches = TABS.filter(t => (t.label + " " + t.desc).toLowerCase().includes(filter.toLowerCase().trim()));
  const openFinder = () => {
    setFilter("");
    finder.current?.showModal();
    finder.current?.querySelector("input")?.focus();
  };

  const changeTab = (newTab: Tab) => {
    finder.current?.close();
    setTab(newTab);
    setQuery("");
    setSidebarOpen(false);
    if (typeof window !== "undefined") {
      if (newTab !== tab) window.history.pushState(null, "", `#${newTab}`);
    }
  };

  useEffect(() => {
    setSession(getStoredSession());
    setThemeMode(getActiveTheme());
    const initialTab = parseTabFromLocation();
    setTab(initialTab);
    if (window.location.hash !== `#${initialTab}`) {
      window.history.replaceState(null, "", `#${initialTab}`);
    }
    setHydrated(true);

    const onHashChange = () => {
      const current = parseTabFromLocation();
      setTab(current);
      setQuery("");
      setSidebarOpen(false);
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("popstate", onHashChange);

    const onAuth = (e: Event) => {
      const ev = e as CustomEvent<UserSession | null>;
      setSession(ev.detail ?? getStoredSession());
    };
    window.addEventListener("authChanged", onAuth);

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("popstate", onHashChange);
      window.removeEventListener("authChanged", onAuth);
    };
  }, []);

  const isAdmin = !!adminId && session?.id === adminId;

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/admin/summary?view=queues", { signal: controller.signal, cache: "no-store" });
        if (res.ok) setQueues(await res.json());
      } catch { /* Keep the last known counts while offline. */ }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    const shortcuts = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openFinder();
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("keydown", shortcuts);
    };
  }, [isAdmin, tab]);

  useEffect(() => {
    try { setSidebarCollapsed(localStorage.getItem("tlf-admin-compact") === "1"); } catch {}
  }, []);

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "void", "thermal"];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    setThemeMode(next);
    applyTheme(next);
  };

  if (!hydrated) {
    return (
      <FullBleed>
        <div className="w-full min-h-[40vh] flex items-center justify-center py-16">
          <LaunchFeedLoader size={32} label="Loading admin console…" />
        </div>
      </FullBleed>
    );
  }

  if (!session) {
    return (
      <FullBleed>
        <GateCard
          title="Sign in required"
          body="You must be signed in with an admin account to access this area."
          action={
            <Link
              href="/handler/sign-in?after_auth_return_to=/admin"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-md text-sm font-semibold bg-signal text-white hover:opacity-90 transition-opacity"
            >
              Go to sign in
            </Link>
          }
        />
      </FullBleed>
    );
  }

  if (!isAdmin) {
    return (
      <FullBleed>
        <GateCard
          title="Access denied"
          body={`Signed in as ${session.email}. This console is restricted to admins.`}
          action={
            <button
              onClick={async () => {
                await logoutSession().catch(() => {});
                window.location.href = "/";
              }}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-md text-sm font-semibold border border-hairline bg-surface text-ink hover:bg-raised transition-colors cursor-pointer"
            >
              Sign out and switch account
            </button>
          }
        />
      </FullBleed>
    );
  }

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];
  const groups: Array<"monitor" | "manage" | "comms" | "founder" | "system"> = [
    "monitor",
    "manage",
    "founder",
    "comms",
    "system",
  ];

  return (
    <div className="admin-workspace h-dvh bg-surface text-ink font-sans flex flex-col overflow-hidden">
      <dialog ref={finder} aria-label="Find an admin section" className="m-auto w-[min(92vw,32rem)] rounded-2xl bg-card text-ink shadow-2xl border border-hairline backdrop:bg-black/45 backdrop:backdrop-blur-sm">
        <div className="flex items-center gap-3 border-b border-hairline p-4">
          <input type="search" aria-label="Search admin sections" placeholder="Jump to a section…" className="flex-1 min-w-0 bg-transparent text-base"
            value={filter} onChange={e => setFilter(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && matches[0]) changeTab(matches[0].id); }} />
          <button aria-label="Close search" onClick={() => finder.current?.close()} className={ui.cx(ui.btnSm, ui.secondary)}>Esc</button>
        </div>
        <div key={filter} className="max-h-[55dvh] overflow-y-auto p-2">
          {matches.map(item => <button key={item.id} onClick={() => changeTab(item.id)}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm text-left hover:bg-surface focus-visible:bg-surface first:bg-signal-dim first:text-signal">
            <TabIcon id={item.id} />{item.label}<span className="ml-auto text-xs text-ink-dim">{GROUP_LABEL[item.group]}</span>
          </button>)}
          {!matches.length && <p className={ui.emptyState}>No sections match your search.</p>}
        </div>
      </dialog>
      {/* Top Header */}
      <header className="h-14 shrink-0 bg-surface flex items-center sticky top-0 z-30 border-b border-hairline">
        {/* Left header column */}
        <div
          className={[
            "h-14 flex items-center justify-between px-3 sm:px-3.5 shrink-0 bg-surface transition-[width] duration-200 border-r border-hairline relative",
            sidebarCollapsed ? "w-16 md:w-16 justify-center" : "w-auto md:w-60",
          ].join(" ")}
        >
          <Link href="/admin" className="flex items-center gap-2 overflow-hidden hover:opacity-85 transition-opacity" title="The Launch Feed - Admin Console">
            <LaunchFeedLogo size={20} className="shrink-0" />
            {!sidebarCollapsed && (
              <>
                <span className="hidden sm:inline font-display font-black text-[13px] tracking-wide text-ink uppercase leading-none whitespace-nowrap">
                  The Launch <span className="text-signal">Feed</span>
                </span>
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-ink text-void leading-none">Admin</span>
              </>
            )}
          </Link>

          {/* Desktop collapse toggle icon positioned directly on the vertical divider border */}
          <button
            type="button"
            onClick={() => {
              try { localStorage.setItem("tlf-admin-compact", sidebarCollapsed ? "0" : "1"); } catch {}
              setSidebarCollapsed(!sidebarCollapsed);
            }}
            className="hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-40 w-6 h-6 rounded-full border border-hairline bg-surface hover:bg-raised text-ink items-center justify-center shadow-xs transition-transform hover:scale-110 cursor-pointer"
            title={sidebarCollapsed ? "Expand sidebar (show labels)" : "Collapse sidebar (icons only)"}
            aria-label={sidebarCollapsed ? "Expand sidebar tab" : "Collapse sidebar tab"}
          >
            <svg
              className="w-3.5 h-3.5 text-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {sidebarCollapsed ? (
                <polyline points="9 18 15 12 9 6" />
              ) : (
                <polyline points="15 18 9 12 15 6" />
              )}
            </svg>
          </button>
        </div>

        {/* Right header section */}
        <div className="flex-1 h-14 flex items-center justify-end px-2 sm:px-4 min-w-0 bg-surface gap-1.5 sm:gap-2">
          <button onClick={openFinder} aria-label="Find admin section" aria-keyshortcuts="Control+k Meta+k"
            className="flex items-center gap-2 min-w-8 h-9 lg:ml-4 mr-auto lg:w-52 rounded-xl px-2 sm:px-3 bg-void text-ink-dim hover:text-ink hover:bg-raised transition-colors">
            <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6"/></svg>
            <span className="hidden lg:block text-[13px]">Find a section</span><kbd className="ml-auto hidden lg:block text-[11px]">⌘ K</kbd>
          </button>
          <div className="hidden lg:flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/submit"
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 border border-signal bg-signal text-white hover:opacity-90 transition-opacity text-xs font-semibold flex items-center gap-1 rounded-md shrink-0"
            >
              Submit
            </Link>
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 border border-hairline bg-surface hover:bg-raised text-ink text-xs font-semibold flex items-center gap-1 transition-colors rounded-md shrink-0"
            >
              Public site
            </Link>
          </div>

          {/* Theme switcher button */}
          <button
            onClick={cycleTheme}
            title={`Theme: ${themeMode}`}
            className="h-8 px-2.5 border border-hairline bg-surface hover:bg-raised text-ink text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 rounded-md"
          >
            <span className="capitalize">{themeMode}</span>
          </button>

          {/* Profile Avatar & Name Pill */}
          <Link
            href="/profile"
            target="_blank"
            rel="noopener noreferrer"
            className="h-8 pl-1 pr-2.5 border border-hairline bg-card hover:border-ink/60 text-ink flex items-center gap-2 shrink-0 rounded-full transition-colors"
            title="View your profile"
          >
            <div className="w-6 h-6 rounded-full bg-ink text-surface flex items-center justify-center text-[10px] font-bold shrink-0 overflow-hidden border border-hairline relative">
              {session.image ? (
                <img
                  src={session.image}
                  alt={session.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                session.avatar
              )}
            </div>
            <span className="hidden xl:inline-block text-xs font-semibold text-ink max-w-[100px] truncate">
              {session.name}
            </span>
          </Link>

          {/* Sign out button on desktop */}
          <button
            type="button"
            onClick={async () => {
              await logoutSession().catch(() => {});
              window.location.href = "/";
            }}
            className="hidden sm:inline-flex h-8 px-3 border border-hairline bg-surface hover:bg-raised text-xs font-semibold text-ink-dim hover:text-ink transition-colors cursor-pointer items-center justify-center rounded-md shrink-0"
          >
            Sign out
          </button>

          {/* Mobile Hamburger Drawer Toggle Button */}
          <button
            aria-expanded={sidebarOpen} onClick={() => { setSidebarCollapsed(false); setSidebarOpen((v) => !v); }}
            className="md:hidden h-8 w-8 border border-hairline bg-surface hover:bg-raised flex items-center justify-center text-ink cursor-pointer shrink-0 rounded-xs"
            aria-label="Toggle navigation menu"
          >
            {sidebarOpen ? (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-void/60 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content row with vertical tab sidebar */}
      <div className="flex flex-1 min-h-0 relative">
        <aside
          className={[
            "shrink-0 border-r border-hairline bg-surface flex flex-col transition-[width] duration-200",
            sidebarCollapsed ? "md:w-16" : "md:w-60",
            "md:sticky md:top-14 md:h-[calc(100vh-3.5rem)]",
            sidebarOpen
              ? "fixed inset-y-0 left-0 z-50 w-64 shadow-2xl flex"
              : "hidden md:flex",
          ].join(" ")}
        >
          {/* Mobile-only Drawer Top Banner */}
          <div className="flex items-center justify-between p-3.5 border-b border-hairline md:hidden bg-surface/50">
            <div className="flex items-center gap-2">
              <LaunchFeedLogo size={18} />
              <span className="text-sm font-semibold">Admin</span>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="w-7 h-7 flex items-center justify-center border border-hairline text-ink-dim hover:text-ink text-xs"
            >
              ✕
            </button>
          </div>

          <nav aria-label="Admin sections" className="flex-1 overflow-y-auto py-4">
            {groups.map((g) => (
              <div key={g} className="mb-4">
                {!sidebarCollapsed ? (
                  <div className="px-5 pb-1.5 text-[10px] uppercase tracking-[.14em] font-semibold text-ink-dim">
                    {GROUP_LABEL[g]}
                  </div>
                ) : (
                  <div className="my-2 border-t border-hairline/60" />
                )}
                <ul className="px-2 space-y-0.5">
                  {TABS.filter((t) => t.group === g).map((t) => {
                    const active = tab === t.id;
                    const badge = t.id === "submissions" || t.id === "orders" ? queues?.[t.id] ?? 0 : 0;
                    return (
                      <li key={t.id}>
                        <button
                          onClick={() => changeTab(t.id)}
                          title={t.label} aria-label={t.label + (badge ? " (" + badge + " pending)" : "")}
                          aria-current={active ? "page" : undefined}
                          className={[
                            "relative w-full h-10 flex items-center gap-3 rounded-xl text-[13px] font-medium transition-colors cursor-pointer",
                            sidebarCollapsed ? "px-0 justify-center" : "px-2.5",
                            t.id === "orders"
                              ? active ? "bg-signal text-on-signal font-semibold" : "bg-signal-dim text-signal hover:brightness-95 font-semibold"
                              : active
                              ? "bg-card text-ink shadow-card font-semibold"
                              : "text-ink-dim hover:text-ink hover:bg-raised/60",
                          ].join(" ")}
                        >
                          <TabIcon id={t.id} className={`w-4 h-4 shrink-0 ${active && t.id !== "orders" ? "text-signal" : "text-current"}`} />
                          {!sidebarCollapsed && <span className="truncate flex-1 text-left">{t.label}</span>}
                          {badge > 0 &&
                            (sidebarCollapsed ? (
                              <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-signal" aria-label={`${badge} pending`} />
                            ) : (
                              <span className="min-w-5 h-5 px-1.5 rounded-full bg-ink text-void text-[10px] font-bold tabular-nums flex items-center justify-center">
                                {badge}
                              </span>
                            ))}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* Mobile Drawer Bottom Actions */}
          <div className="p-3 border-t border-hairline space-y-2 md:hidden bg-surface/40">
            <Link
              href="/"
              target="_blank"
              className="w-full px-3 py-1.5 border border-hairline text-xs font-bold flex items-center justify-between text-ink hover:bg-raised"
            >
              <span>Public site</span>
              <span className="text-[10px] text-ink-faint">thelaunchfeed.com</span>
            </Link>
            <button
              onClick={async () => {
                await logoutSession().catch(() => {});
                window.location.href = "/";
              }}
              className="w-full px-3 py-1.5 border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-bold text-center hover:bg-rose-500/20 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </aside>

        <main id="main" key={tab} className="flex-1 min-w-0 p-4 sm:p-6 lg:px-8 flex flex-col overflow-y-auto bg-void">
          <div className="flex items-center gap-3 mb-6 shrink-0">
            <div className="hidden sm:grid size-12 shrink-0 place-items-center rounded-2xl bg-signal-dim text-signal">
              <TabIcon id={tab} className="size-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{activeTab.label}</h1>
              <p className="text-[13px] text-ink-dim mt-1 max-w-2xl">{activeTab.desc}</p>
            </div>
            {tab === "overview" && <button onClick={() => changeTab("orders")} className="hidden lg:flex ml-auto gap-2 items-center rounded-full bg-signal text-on-signal text-sm font-semibold py-2.5 px-4">
              <TabIcon id="orders" /> Directory orders {queues && <span className="tabular-nums">· {queues.orders}</span>} →
            </button>}
          </div>
          <div className="admin-content flex-1 min-w-0 font-sans">
            {tab === "overview" && <OverviewTab onNavigate={changeTab} orders={queues?.orders} />}
            {tab === "products" && <ProductsTab query={query} setQuery={setQuery} />}
            {tab === "submissions" && <SubmissionsTab />}
            {tab === "users" && <UsersTab query={query} setQuery={setQuery} />}
            {tab === "moderation" && <ModerationTab />}
            {tab === "featured" && <FeaturedTab />}
            {tab === "categories" && <CategoriesTab />}
            {tab === "orders" && <OrderDashboard admin catalog={directoryCatalog} />}
            {tab === "embeds" && <DirectoryEmbedsTab />}
            {tab === "indexing" && <IndexingTab />}
            {tab === "outreach" && <OutreachTab />}
            {tab === "revenue" && <RevenueTab />}
            {tab === "founder" && <FounderTab session={session} />}
            {tab === "broadcast" && <BroadcastTab />}
            {tab === "emails" && <EmailsTab session={session} />}
            {tab === "automation" && <AutomationTab />}
            {tab === "seed" && <SeedDataTab />}
          </div>
        </main>
      </div>
    </div>
  );
}

/* ─────────────────────────── shared UI ─────────────────────────── */

function FullBleed({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface text-ink font-sans flex items-center justify-center p-6">
      {children}
    </div>
  );
}

function GateCard({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-hairline rounded-xl bg-card shadow-card p-6 max-w-xl w-full">
      <h1 className="text-base font-semibold text-ink mb-2">{title}</h1>
      <p className="text-sm text-ink-dim leading-relaxed mb-4">{body}</p>
      {action}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 bg-card shadow-card ${accent ? "border-signal/40" : "border-hairline"}`}>
      <div className="text-xs font-medium text-ink-dim">{label}</div>
      <div className={`font-mono text-[28px] leading-none font-semibold mt-2 tabular-nums ${accent ? "text-signal" : "text-ink"}`}>{value}</div>
      {hint ? <div className="font-sans text-xs text-ink-dim mt-1.5 truncate">{hint}</div> : null}
    </div>
  );
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-5 py-4 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold tracking-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}

function useAsync<T>(fn: () => Promise<T>, deps: React.DependencyList): { data: T | null; refresh: () => Promise<void>; loading: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [trigger, setTrigger] = useState(0);

  const refresh = React.useCallback(async () => {
    setTrigger((c) => c + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fn()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, trigger]);

  return { data, refresh, loading };
}

function TabLoader({ label = "Loading data..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[340px] w-full border border-hairline/60 bg-surface/20 py-16">
      <LaunchFeedLoader size={32} label={label} />
    </div>
  );
}

/* ─────────────────────────── OverviewTab ─────────────────────────── */

function OverviewTab({ onNavigate, orders }: { onNavigate: (t: Tab) => void; orders?: number }) {
  const featured = useAsync(() => listSlots("FEATURED"), []);
  const rotating = useAsync(() => listSlots("ROTATING"), []);
  const rail = useAsync(() => listSlots("RAIL"), []);
  const cats = useAsync(() => listCategories(), []);
  const subs = useAsync(() => listSubmissions(), []);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (Array.isArray(d.products)) setProducts(d.products);
        if (Array.isArray(d.users)) setUsers(d.users);
      })
      .catch(() => {})
      .finally(() => setSummaryLoading(false));
  }, []);

  if (featured.loading || rotating.loading || rail.loading || cats.loading || subs.loading || summaryLoading) {
    return <TabLoader label="Loading dashboard metrics..." />;
  }

  const queue = (subs.data || []).filter((s) => s.status === "SCHEDULED");
  const totalVotes = products.reduce((a, p) => a + p.votes, 0);
  const top = [...products].sort((a, b) => b.votes - a.votes).slice(0, 5);
  const maxVotes = top[0]?.votes || 1;
  const previewSub = previewId ? queue.find((s) => s.id === previewId) ?? null : null;

  return (
    <div className="space-y-5 pb-6">
      {queue.length > 0 && (
        <div className="rounded-xl border border-signal/40 bg-signal-dim px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-ink">
              <b>{queue.length} submission{queue.length === 1 ? "" : "s"}</b> waiting for review. The next one goes live{" "}
              {new Date(queue[0].scheduledFor).toLocaleString()} unless rejected.
            </span>
          </div>
          <button
            onClick={() => onNavigate("submissions")}
            className="h-8 px-3 text-xs font-semibold rounded-md bg-signal text-white hover:opacity-90 cursor-pointer shrink-0"
          >
            Review queue
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {([
          { id: "orders", label: "Open orders", value: orders?.toLocaleString() ?? "–", hint: "Directory queue" },
          { id: "submissions", label: "Pending review", value: queue.length.toLocaleString(), hint: "Launch queue" },
          { id: "products", label: "Live products", value: products.length.toLocaleString(), hint: totalVotes.toLocaleString() + " votes" },
          { id: "users", label: "Accounts", value: users.length.toLocaleString(), hint: "Manage users" },
        ] as const).map(item => (
          <button key={item.id} onClick={() => onNavigate(item.id)}
            className="admin-metric group text-left p-4 sm:p-5 min-w-0 transition-transform motion-safe:hover:-translate-y-0.5">
            <span className="flex items-center justify-between gap-1 text-[13px] font-medium text-ink-dim">
              {item.label}<TabIcon id={item.id} className="size-4 shrink-0 text-signal" />
            </span>
            <strong className="block my-3 text-3xl sm:text-4xl tracking-tight font-semibold tabular-nums">{item.value}</strong>
            <span className="text-xs font-medium text-ink-dim group-hover:text-signal">{item.hint} →</span>
          </button>
        ))}
      </div>

      <dl className="flex flex-wrap justify-between gap-x-6 gap-y-2 bg-surface/60 rounded-2xl px-5 py-4 text-[13px]">
        {[
          { k: "Featured ticker", v: featured.data?.length ?? 0 },
          { k: "Rotating spotlight", v: rotating.data?.length ?? 0 },
          { k: "Sidebar spotlight", v: (rail.data ?? []).filter((s) => !s.subscription?.expiresAt || new Date(s.subscription.expiresAt) > new Date()).length },
          { k: "Categories", v: cats.data?.length ?? 0 },
        ].map((f) => (
          <div key={f.k} className="flex items-baseline gap-2">
            <dt className="text-ink-dim">{f.k}</dt>
            <dd className="font-mono font-semibold text-ink tabular-nums">{f.v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
          <SectionTitle
            action={
              <button onClick={() => onNavigate("submissions")} className="text-xs font-semibold text-signal hover:underline cursor-pointer">
                Open queue
              </button>
            }
          >
            Review queue
          </SectionTitle>
          {queue.length === 0 ? (
            <div className="px-4 py-10 text-center font-sans text-sm text-ink-dim">Nothing waiting. New submissions appear here.</div>
          ) : (
            <ul>
              {queue.slice(0, 5).map((s) => (
                <li key={s.id} className="px-4 py-3 border-t border-hairline first:border-t-0 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-sans text-sm font-semibold text-ink truncate">{s.name}</div>
                    <div className="font-sans text-xs text-ink-dim truncate">{s.tagline}</div>
                  </div>
                  <SubmissionTimer target={s.scheduledFor.toString()} compact />
                  <button
                    onClick={() => setPreviewId(s.id)}
                    className="h-7 px-2.5 text-xs font-semibold rounded-md border border-hairline hover:border-ink text-ink cursor-pointer shrink-0"
                  >
                    Preview
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
          <SectionTitle>Top 5 by votes</SectionTitle>
          {top.length === 0 ? (
            <div className="px-4 py-10 text-center font-sans text-sm text-ink-dim">No live products yet.</div>
          ) : (
            <ul>
              {top.map((p, i) => (
                <li key={p.id} className="px-4 py-3 border-t border-hairline first:border-t-0">
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-xs text-ink-faint tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/product/${p.slug}`} prefetch={false} className="block text-sm font-semibold text-ink hover:text-signal truncate">{p.name}</Link>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-ink">{p.votes.toLocaleString()} votes</span>
                  </div>
                  <div className="ml-8 mt-1.5 h-1 rounded-full bg-raised overflow-hidden">
                    <div className="h-full rounded-full bg-signal/70" style={{ width: `${Math.max(4, (p.votes / maxVotes) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {previewSub && <SubmissionPreview sub={previewSub} onClose={() => setPreviewId(null)} />}
    </div>
  );
}

/* ─────────────────────────── ProductsTab ─────────────────────────── */

function ProductsTab({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/admin/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setProducts(d.products || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <TabLoader label="Loading product catalog..." />;
  }

  const filtered = products.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q) ||
      p.maker.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });
  return (
    <div className="flex flex-col gap-4 min-h-0">
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products by name, maker, category…"
          className={ui.cx(ui.input, "font-sans flex-1 min-w-[220px]")}
        />
        <span className="font-sans text-xs text-ink-dim tabular-nums">
          {filtered.length} of {products.length} products
        </span>
      </div>
      <div className={ui.cx(ui.tableWrap, "min-h-0")}>
        <table className={ui.cx(ui.table, "min-w-[720px]")}>
          <thead className={ui.thead}>
            <tr>
              <th className={ui.th}>Product</th>
              <th className={ui.th}>Maker</th>
              <th className={ui.th}>Category</th>
              <th className={ui.cx(ui.th, "text-right")}>Votes</th>
              <th className={ui.cx(ui.th, "text-right")}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className={ui.tr}>
                <td className={ui.cx(ui.td, "max-w-[360px]")}>
                  <div className="font-semibold text-ink truncate">{p.name}</div>
                  <div className="text-xs text-ink-dim truncate">{p.tagline}</div>
                </td>
                <td className={ui.cx(ui.td, "text-ink-dim")}>{p.maker}</td>
                <td className={ui.td}>
                  <span className={ui.pill()}>{p.category}</span>
                </td>
                <td className={ui.cx(ui.td, "tabular-nums text-right font-semibold")}>▲ {p.votes}</td>
                <td className={ui.cx(ui.td, "text-right")}>
                  <Link
                    href={`/product/${p.slug || slugify(p.name)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    prefetch={false}
                    className={ui.cx(ui.btnSm, ui.secondary)}
                  >
                    View ↗
                  </Link>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className={ui.emptyState}>
                  {query.trim() ? <>No products match “{query}”.</> : "No live products yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Role selector pill. Only allows selecting MAKER or MODERATOR.
 */
function ParallelogramRoleDropdown({
  role,
  onChange,
  disabled,
  size = "sm",
}: {
  role: string;
  onChange: (newRole: "MAKER" | "MODERATOR") => void;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMousedown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleMousedown);
    }
    return () => {
      document.removeEventListener("mousedown", handleMousedown);
    };
  }, [open]);

  const isMod = role === "MODERATOR";
  const isAdmin = role === "ADMIN";
  const isMaker = !isMod && !isAdmin;

  return (
    <div ref={ref} className="relative inline-block text-left">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`group inline-flex items-center gap-1.5 rounded-full ${
          size === "md" ? "h-8 pl-3.5 pr-2.5 text-xs" : "h-6 pl-2.5 pr-2 text-[10px]"
        } font-bold uppercase tracking-wide transition-colors cursor-pointer border ${
          isAdmin
            ? "bg-signal-dim border-signal/40 text-signal"
            : isMod
            ? "bg-sky-500/10 border-sky-500/40 text-sky-600 dark:text-sky-400 hover:border-sky-500"
            : "bg-card border-hairline text-ink-dim hover:text-ink hover:border-ink/60"
        } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <span className="truncate">
          {isAdmin ? "ADMIN" : isMod ? "MODERATOR" : "MAKER"}
        </span>
        <svg
          className={`w-2.5 h-2.5 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path strokeLinecap="square" d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          className="absolute left-0 mt-1 z-50 min-w-[140px] p-1 rounded-lg bg-card border border-hairline shadow-[var(--shadow-lift)]"
        >
          <button
            type="button"
            onClick={() => {
              onChange("MAKER");
              setOpen(false);
            }}
            className={`w-full text-left h-8 px-2.5 rounded-md text-[11px] font-bold uppercase transition-colors cursor-pointer flex items-center justify-between ${
              isMaker ? "bg-signal-dim text-signal" : "text-ink hover:bg-surface"
            }`}
          >
            <span>MAKER</span>
            {isMaker && <span className="text-signal">✓</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              onChange("MODERATOR");
              setOpen(false);
            }}
            className={`w-full text-left h-8 px-2.5 rounded-md text-[11px] font-bold uppercase transition-colors cursor-pointer flex items-center justify-between ${
              isMod ? "bg-sky-500/10 text-sky-600 dark:text-sky-400" : "text-ink hover:bg-surface"
            }`}
          >
            <span>MODERATOR</span>
            {isMod && <span>✓</span>}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── UsersTab (Full Admin Capabilities) ─────────────────────────── */

function UsersTab({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  const [users, setUsers] = useState<AdminUserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessFilter, setAccessFilter] = useState("ALL");
  const [accessUser, setAccessUser] = useState<AdminUserData | null>(null);
  const [accessError, setAccessError] = useState("");
  const accessDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (accessUser) accessDialog.current?.showModal();
  }, [accessUser]);
  const [roleFilter, setRoleFilter] = useState<"ALL" | "ADMIN" | "MODERATOR" | "MAKER">("ALL");
  const [verifiedFilter, setVerifiedFilter] = useState<"ALL" | "VERIFIED" | "UNVERIFIED">("ALL");
  const [visibilityFilter, setVisibilityFilter] = useState<"ALL" | "PUBLIC" | "PRIVATE">("ALL");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "products" | "votes" | "name">("newest");
  const [flash, setFlash] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Modals state
  const [editingUser, setEditingUser] = useState<AdminUserData | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingUser, setDeletingUser] = useState<AdminUserData | null>(null);

  // Edit form state
  const [editForm, setEditForm] = useState({
    name: "",
    username: "",
    email: "",
    title: "",
    bio: "",
    websiteUrl: "",
    twitterHandle: "",
    githubHandle: "",
    role: "MAKER" as "MAKER" | "MODERATOR" | "ADMIN",
    emailVerified: false,
    isProfilePublic: true,
    showRevenuePublic: false,
  });

  // Create form state
  const [createForm, setCreateForm] = useState({
    name: "",
    username: "",
    email: "",
    title: "",
    bio: "",
    websiteUrl: "",
    twitterHandle: "",
    githubHandle: "",
    role: "MAKER" as "MAKER" | "MODERATOR" | "ADMIN",
    emailVerified: true,
    isProfilePublic: true,
    showRevenuePublic: false,
  });

  const loadUsers = React.useCallback(async () => {
    try {
      const data = await getAdminUsersAction();
      setUsers(data);
    } catch (e) {
      console.error("Failed to load admin users:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const showFlash = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  };

  const handleRoleChange = (u: AdminUserData, role: "MAKER" | "MODERATOR" | "ADMIN") => {
    startTransition(async () => {
      try {
        await updateUserRoleAction(u.id, role);
        showFlash(`Role updated for @${u.username} to ${role}`);
        await loadUsers();
      } catch (err: any) {
        showFlash(`Failed to update role: ${err.message}`);
      }
    });
  };

  const handleToggleVerified = (u: AdminUserData) => {
    startTransition(async () => {
      try {
        await updateUserProfileAdminAction(u.id, { emailVerified: !u.emailVerified });
        showFlash(`Email verification toggled for @${u.username}`);
        await loadUsers();
      } catch (err: any) {
        showFlash(`Error: ${err.message}`);
      }
    });
  };

  const handleToggleVisibility = (u: AdminUserData) => {
    startTransition(async () => {
      try {
        await updateUserProfileAdminAction(u.id, { isProfilePublic: !u.isProfilePublic });
        showFlash(`Profile visibility toggled for @${u.username}`);
        await loadUsers();
      } catch (err: any) {
        showFlash(`Error: ${err.message}`);
      }
    });
  };

  const openEditModal = (u: AdminUserData) => {
    setEditingUser(u);
    setEditForm({
      name: u.name,
      username: u.username,
      email: u.email,
      title: u.title || "",
      bio: u.bio || "",
      websiteUrl: u.websiteUrl || "",
      twitterHandle: u.twitterHandle || "",
      githubHandle: u.githubHandle || "",
      role: u.role,
      emailVerified: u.emailVerified,
      isProfilePublic: u.isProfilePublic,
      showRevenuePublic: u.showRevenuePublic,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    startTransition(async () => {
      try {
        await updateUserProfileAdminAction(editingUser.id, editForm);
        showFlash(`✓ Profile updated for @${editForm.username}`);
        setEditingUser(null);
        await loadUsers();
      } catch (err: any) {
        showFlash(`Failed to save: ${err.message}`);
      }
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await createUserAdminAction(createForm);
        if (!res.success) {
          showFlash(`Creation failed: ${res.error}`);
          return;
        }
        showFlash(`✓ Created user @${createForm.username}`);
        setIsCreating(false);
        setCreateForm({
          name: "",
          username: "",
          email: "",
          title: "",
          bio: "",
          websiteUrl: "",
          twitterHandle: "",
          githubHandle: "",
          role: "MAKER",
          emailVerified: true,
          isProfilePublic: true,
          showRevenuePublic: false,
        });
        await loadUsers();
      } catch (err: any) {
        showFlash(`Creation error: ${err.message}`);
      }
    });
  };

  const changeAccess = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessUser || pending) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    const { id, ban, handle } = accessUser;
    setAccessError("");
    startTransition(async () => {
      try {
        const result = await setUserBanAction({ userId: id, banned: !ban, reason });
        if ("error" in result) {
          setAccessError(result.error);
          await loadUsers();
          return;
        }
        setUsers(rows => rows.map(row => row.id === id ? { ...row, ban: result.ban } : row));
        accessDialog.current?.close();
        showFlash(result.ban ? `Banned ${handle} and revoked active sessions.` : `Restored access for ${handle}.`);
      } catch {
        setAccessError("Could not update access. Refresh the user list and try again.");
      }
    });
  };

  const handleDeleteUser = (u: AdminUserData) => {
    startTransition(async () => {
      try {
        const res = await deleteUserAdminAction(u.id);
        if (!res.success) {
          showFlash(`Delete failed: ${res.error}`);
          return;
        }
        showFlash(`✓ Deleted user @${u.username}`);
        setDeletingUser(null);
        await loadUsers();
      } catch (err: any) {
        showFlash(`Delete error: ${err.message}`);
      }
    });
  };

  if (loading) {
    return <TabLoader label="Loading administrative user directory..." />;
  }

  // Telemetry counts
  const totalCount = users.length;
  const bannedCount = users.filter(u => u.ban).length;
  const adminCount = users.filter((u) => u.role === "ADMIN").length;
  const modCount = users.filter((u) => u.role === "MODERATOR").length;
  const makerCount = users.filter((u) => u.role === "MAKER").length;
  const verifiedCount = users.filter((u) => u.emailVerified).length;
  const publicCount = users.filter((u) => u.isProfilePublic).length;

  // Filter and Sort
  const filtered = users
    .filter((u) => {
      if (accessFilter === "BANNED" && !u.ban) return false;
      if (accessFilter === "ACTIVE" && u.ban) return false;
      // Role filter
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      // Verified filter
      if (verifiedFilter === "VERIFIED" && !u.emailVerified) return false;
      if (verifiedFilter === "UNVERIFIED" && u.emailVerified) return false;
      // Visibility filter
      if (visibilityFilter === "PUBLIC" && !u.isProfilePublic) return false;
      if (visibilityFilter === "PRIVATE" && u.isProfilePublic) return false;

      // Text query
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        (u.title && u.title.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (sortBy === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortBy === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === "products") return b.productCount - a.productCount;
      if (sortBy === "votes") return b.voteCount - a.voteCount;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return 0;
    });

  return (
    <div className="flex flex-col gap-4 min-h-0">
      {/* Toast feedback banner */}
      {flash && (
        <div className="rounded-xl border p-3 border-signal/40 bg-signal/10 text-signal text-xs font-bold flex items-center justify-between shrink-0">
          <span>{flash}</span>
          <button onClick={() => setFlash(null)} className="text-ink-dim hover:text-ink">
            ✕
          </button>
        </div>
      )}

      {/* User totals */}
      <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 shrink-0">
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-ink-dim uppercase font-bold">Total Users</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-ink">{totalCount}</div>
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-signal uppercase font-bold">Admins</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-signal">{adminCount}</div>
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-ink-dim uppercase font-bold">Moderators</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-ink">{modCount}</div>
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-ink-dim uppercase font-bold">Makers</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-ink">{makerCount}</div>
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-ink-dim uppercase font-bold">Verified</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-ink">{verifiedCount}</div>
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-2.5 sm:p-3 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[10px] sm:text-[10px] text-ink-dim uppercase font-bold">Public Profiles</div>
          <div className="text-lg sm:text-xl font-bold font-sans text-ink">{publicCount}</div>
        </div>
      </div>

      {/* Controls Bar: Search, Filters, Sort, Actions */}
      <div className="rounded-xl border border-hairline bg-card shadow-card p-3.5 space-y-3 shrink-0">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search users by name, username, email, title…"
            className={ui.cx(ui.input, "w-full md:flex-1 shrink-0 md:shrink")}
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsCreating(true)}
              className={ui.cx(ui.btn, ui.primary, "shrink-0")}
            >
              <span>+</span>
              <span>Create User</span>
            </button>
            <button
              onClick={() => loadUsers()}
              disabled={pending}
              className={ui.cx(ui.btn, ui.secondary, "shrink-0")}
              title="Refresh User List"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        {/* Filter & Sort Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 pt-1 border-t border-hairline/60">
          <div>
            <label className={ui.cx(ui.label, "mb-1.5")} htmlFor="user-access">Account access</label>
            <select id="user-access" value={accessFilter} onChange={e => setAccessFilter(e.target.value)}
              className={ui.cx(ui.input, "cursor-pointer w-full")}>
              <option value="ALL">All users ({totalCount})</option>
              <option value="ACTIVE">Active ({totalCount - bannedCount})</option>
              <option value="BANNED">Banned ({bannedCount})</option>
            </select>
          </div>
          <div>
            <label className={ui.cx(ui.label, "mb-1.5")}>Role Filter</label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              className={ui.cx(ui.input, "cursor-pointer w-full")}
            >
              <option value="ALL">All Roles ({totalCount})</option>
              <option value="ADMIN">Admins ({adminCount})</option>
              <option value="MODERATOR">Moderators ({modCount})</option>
              <option value="MAKER">Makers ({makerCount})</option>
            </select>
          </div>

          <div>
            <label className={ui.cx(ui.label, "mb-1.5")}>Email Verification</label>
            <select
              value={verifiedFilter}
              onChange={(e) => setVerifiedFilter(e.target.value as any)}
              className={ui.cx(ui.input, "cursor-pointer w-full")}
            >
              <option value="ALL">All Status</option>
              <option value="VERIFIED">Verified ({verifiedCount})</option>
              <option value="UNVERIFIED">Unverified ({totalCount - verifiedCount})</option>
            </select>
          </div>

          <div>
            <label className={ui.cx(ui.label, "mb-1.5")}>Public Profile</label>
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as any)}
              className={ui.cx(ui.input, "cursor-pointer w-full")}
            >
              <option value="ALL">All Visibility</option>
              <option value="PUBLIC">Public ({publicCount})</option>
              <option value="PRIVATE">Private ({totalCount - publicCount})</option>
            </select>
          </div>

          <div>
            <label className={ui.cx(ui.label, "mb-1.5")}>Sort By</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className={ui.cx(ui.input, "cursor-pointer w-full")}
            >
              <option value="newest">Newest Joined</option>
              <option value="oldest">Oldest Joined</option>
              <option value="products">Most Products</option>
              <option value="votes">Most Votes Cast</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Interactive Table — Contained & Scrollable */}
      <div className="rounded-xl border border-hairline bg-card shadow-card min-h-0 overflow-x-auto relative">
        <table className={ui.cx(ui.table, "min-w-[960px]")}>
          <thead className={ui.thead}>
            <tr>
              <th className={ui.th}>User / Creator</th>
              <th className={ui.th}>Email &amp; Auth</th>
              <th className={ui.th}>Role</th>
              <th className={ui.th}>Visibility</th>
              <th className={ui.cx(ui.th, "text-center")}>Products</th>
              <th className={ui.cx(ui.th, "text-center")}>Votes</th>
              <th className={ui.cx(ui.th, "text-center")}>Comments</th>
              <th className={ui.th}>Joined</th>
              <th className={ui.cx(ui.th, "text-right")}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className={ui.tr}>
                {/* User Info */}
                <td className={ui.td}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-md bg-ink text-surface flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden border border-hairline relative">
                      {u.image ? (
                        <img src={u.image} alt={u.name} className="w-full h-full object-cover" />
                      ) : (
                        (u.name || u.username).slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-ink">{u.name}</span>
                        {u.ban && <span className={ui.pill("bad")}>Banned</span>}
                        {u.hasFounderPage && <Link
                          href={founderPath(u.username)}
                          target="_blank"
                          prefetch={false}
                          className="text-[10px] text-ink-dim hover:text-signal"
                          title="Open public profile"
                        >
                          ↗
                        </Link>}
                      </div>
                      <div className="text-[11px] text-ink-dim flex items-center gap-1.5 mt-0.5">
                        <span>@{u.username}</span>
                        {u.title && <span className="text-ink-faint truncate max-w-[140px]">· {u.title}</span>}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Email & Verified Toggle */}
                <td className={ui.td}>
                  <div className="space-y-1">
                    <div className="text-xs text-ink truncate max-w-[180px]">{u.email}</div>
                    <button
                      onClick={() => handleToggleVerified(u)}
                      disabled={pending}
                      className={`text-[10px] px-1.5 py-0.2 border uppercase font-bold cursor-pointer transition-colors ${
                        u.emailVerified
                          ? "border-signal/40 bg-signal/10 text-signal hover:bg-signal/20"
                          : "border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                      }`}
                      title="Click to toggle email verification"
                    >
                      {u.emailVerified ? "✓ Verified" : "Unverified"}
                    </button>
                  </div>
                </td>

                {/* Role Switcher — Parallelogram styled, allows only MAKER / MODERATOR */}
                <td className={ui.td}>
                  <ParallelogramRoleDropdown
                    role={u.role}
                    onChange={(r) => handleRoleChange(u, r)}
                    disabled={pending}
                  />
                </td>

                {/* Visibility Toggle */}
                <td className={ui.td}>
                  <button
                    onClick={() => handleToggleVisibility(u)}
                    disabled={pending}
                    className={`text-[10px] px-1.5 py-0.5 border uppercase font-bold cursor-pointer transition-colors ${
                      u.isProfilePublic
                        ? "border-hairline text-ink-dim hover:border-ink hover:text-ink"
                        : "border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                    }`}
                    title="Click to toggle public profile visibility"
                  >
                    {u.isProfilePublic ? "Public" : "Private"}
                  </button>
                </td>

                {/* Counts */}
                <td className={ui.cx(ui.td, "tabular-nums text-center font-bold text-ink")}>
                  {u.productCount}
                </td>
                <td className={ui.cx(ui.td, "tabular-nums text-center text-ink-dim")}>
                  {u.voteCount}
                </td>
                <td className={ui.cx(ui.td, "tabular-nums text-center text-ink-dim")}>
                  {u.commentCount}
                </td>

                {/* Joined Date */}
                <td className={ui.cx(ui.td, "tabular-nums text-ink-dim text-xs whitespace-nowrap")}>
                  {new Date(u.createdAt).toISOString().slice(0, 10)}
                </td>

                {/* Action Buttons */}
                <td className={ui.cx(ui.td, "text-right whitespace-nowrap")}>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => openEditModal(u)}
                      className={ui.cx(ui.btnSm, ui.secondary)}
                    >
                      Edit
                    </button>
                    {(u.canBan || u.ban) && (
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`${u.ban ? "Unban" : "Ban"} ${u.handle}`}
                        onClick={() => {
                          setAccessUser(u);
                          setAccessError("");
                        }}
                        className={ui.cx(ui.btnSm, u.ban ? ui.success : ui.secondary)}
                      >
                        {u.ban ? "Unban" : "Ban"}
                      </button>
                    )}
                    <button
                      onClick={() => setDeletingUser(u)}
                      className={ui.cx(ui.btnSm, ui.danger)}
                      title="Delete User"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className={ui.cx(ui.td, "text-center text-ink-dim text-xs")}>
                  No users match the search and filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <dialog ref={accessDialog} aria-labelledby="access-title"
        onCancel={e => { if (pending) e.preventDefault(); }}
        onClose={() => setAccessUser(null)}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-hairline bg-card p-5 text-ink shadow-2xl backdrop:bg-black/60">
        {accessUser && <form onSubmit={changeAccess} className="space-y-4">
          <div>
            <h3 id="access-title" className="text-lg font-semibold break-all">
              {accessUser.ban ? "Unban" : "Ban"} {accessUser.handle}?
            </h3>
            <p className="text-sm text-ink-dim break-all">{accessUser.email}</p>
          </div>
          {accessUser.ban ? <>
            <div className={ui.cx(ui.well, "p-3 text-sm break-words")}>
              <strong>Banned on {new Date(accessUser.ban.since).toLocaleDateString()}</strong>
              {accessUser.ban.reason && <p className="mt-1 whitespace-pre-wrap">{accessUser.ban.reason}</p>}
            </div>
            <p className={ui.help}>This user can sign in again. Previous sessions will stay signed out.</p>
          </> : <>
            <p className={ui.help}>This ends active sessions and blocks sign-in until an admin lifts the ban.
              Existing products, comments, votes and profile visibility stay unchanged.</p>
            <label className={ui.label}>Private reason (optional)
              <textarea name="reason" rows={3} maxLength={500} placeholder="Add context for other admins"
                className={ui.cx(ui.textarea, "mt-1.5 block w-full")} />
            </label>
          </>}
          {accessError && <p role="alert" className={ui.notice("bad")}>{accessError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} className={ui.cx(ui.btn, ui.secondary)}
              onClick={() => accessDialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={pending}
              className={ui.cx(ui.btn, accessUser.ban ? ui.primary : "bg-rose-600 text-white hover:bg-rose-700")}>
              {pending ? "Saving…" : accessUser.ban ? "Unban user" : "Ban user"}
            </button>
          </div>
        </form>}
      </dialog>

      {/* Edit User Modal */}
      {editingUser && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="rounded-xl border border-hairline bg-card shadow-card shadow-[var(--shadow-lift)] p-6 max-w-xl w-full space-y-4 max-h-[90vh] overflow-y-auto text-ink">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <div className="text-[10px] text-signal font-bold uppercase">ADMINISTRATIVE USER EDITOR</div>
                <h3 className="text-base font-bold text-ink">Edit @{editingUser.username}</h3>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="text-ink-dim hover:text-ink text-sm p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Full Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Username / Handle</label>
                  <input
                    type="text"
                    required
                    value={editForm.username}
                    onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Email Address</label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Job Title / Headline</label>
                  <input
                    type="text"
                    placeholder="e.g. Founder & CTO"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
              </div>

              <div>
                <label className={ui.cx(ui.label, "mb-1.5")}>Bio / Story</label>
                <textarea
                  rows={3}
                  value={editForm.bio}
                  onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  className={ui.cx(ui.textarea, "w-full")}
                  placeholder="Founder bio or manifesto..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Website URL</label>
                  <input
                    type="url"
                    value={editForm.websiteUrl}
                    onChange={(e) => setEditForm({ ...editForm, websiteUrl: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                    placeholder="https://..."
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>𝕏 / Twitter Handle</label>
                  <input
                    type="text"
                    value={editForm.twitterHandle}
                    onChange={(e) => setEditForm({ ...editForm, twitterHandle: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                    placeholder="username"
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>GitHub Handle</label>
                  <input
                    type="text"
                    value={editForm.githubHandle}
                    onChange={(e) => setEditForm({ ...editForm, githubHandle: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                    placeholder="username"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-hairline">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Role Assignment</label>
                  <ParallelogramRoleDropdown
                    role={editForm.role}
                    onChange={(r) => setEditForm({ ...editForm, role: r })}
                    size="md"
                  />
                </div>
                <div className="space-y-1.5 pt-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.emailVerified}
                      onChange={(e) => setEditForm({ ...editForm, emailVerified: e.target.checked })}
                      className={ui.checkbox}
                    />
                    <span className="text-[11px] font-bold">Email Verified</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.isProfilePublic}
                      onChange={(e) => setEditForm({ ...editForm, isProfilePublic: e.target.checked })}
                      className={ui.checkbox}
                    />
                    <span className="text-[11px] font-bold">Public Profile Visible</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.showRevenuePublic}
                      onChange={(e) => setEditForm({ ...editForm, showRevenuePublic: e.target.checked })}
                      className={ui.checkbox}
                    />
                    <span className="text-[11px] font-bold">Show Revenue Publicly</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className={ui.cx(ui.btn, ui.secondary)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className={ui.cx(ui.btn, ui.primary)}
                >
                  {pending ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Create User Modal */}
      {isCreating && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="rounded-xl border border-hairline bg-card shadow-card shadow-[var(--shadow-lift)] p-6 max-w-xl w-full space-y-4 max-h-[90vh] overflow-y-auto text-ink">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <div className="text-[10px] text-signal font-bold uppercase">PROVISION USER ACCOUNT</div>
                <h3 className="text-base font-bold text-ink">Create New User</h3>
              </div>
              <button
                onClick={() => setIsCreating(false)}
                className="text-ink-dim hover:text-ink text-sm p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Satoshi Nakamoto"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Username *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. satoshi"
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="satoshi@example.com"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Job Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Chief Architect"
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
              </div>

              <div>
                <label className={ui.cx(ui.label, "mb-1.5")}>Bio</label>
                <textarea
                  rows={2}
                  placeholder="Short founder biography..."
                  value={createForm.bio}
                  onChange={(e) => setCreateForm({ ...createForm, bio: e.target.value })}
                  className={ui.cx(ui.textarea, "w-full")}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Website</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={createForm.websiteUrl}
                    onChange={(e) => setCreateForm({ ...createForm, websiteUrl: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>𝕏 / Twitter</label>
                  <input
                    type="text"
                    placeholder="@handle"
                    value={createForm.twitterHandle}
                    onChange={(e) => setCreateForm({ ...createForm, twitterHandle: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>GitHub</label>
                  <input
                    type="text"
                    placeholder="@handle"
                    value={createForm.githubHandle}
                    onChange={(e) => setCreateForm({ ...createForm, githubHandle: e.target.value })}
                    className={ui.cx(ui.input, "w-full")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-hairline">
                <div>
                  <label className={ui.cx(ui.label, "mb-1.5")}>Initial Role</label>
                  <ParallelogramRoleDropdown
                    role={createForm.role}
                    onChange={(r) => setCreateForm({ ...createForm, role: r })}
                    size="md"
                  />
                </div>
                <div className="space-y-1.5 pt-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.emailVerified}
                      onChange={(e) => setCreateForm({ ...createForm, emailVerified: e.target.checked })}
                      className={ui.checkbox}
                    />
                    <span className="text-[11px] font-bold">Email Verified</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.isProfilePublic}
                      onChange={(e) => setCreateForm({ ...createForm, isProfilePublic: e.target.checked })}
                      className={ui.checkbox}
                    />
                    <span className="text-[11px] font-bold">Public Profile Visible</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className={ui.cx(ui.btn, ui.secondary)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className={ui.cx(ui.btn, ui.primary)}
                >
                  {pending ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUser && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="rounded-xl border shadow-[var(--shadow-lift)] border-rose-500/50 p-6 max-w-md w-full space-y-4 text-ink">
            <div className="text-xs uppercase font-bold text-rose-400">DANGER: PERMANENT USER DELETION</div>
            <h3 className="text-base font-bold text-ink">Delete user @{deletingUser.username}?</h3>
            <p className="text-xs text-ink-dim font-sans leading-relaxed">
              This action will permanently delete <strong>{deletingUser.name}</strong> ({deletingUser.email}), their active sessions, votes, and comments. This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                onClick={() => setDeletingUser(null)}
                className={ui.cx(ui.btn, ui.secondary)}
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteUser(deletingUser)}
                disabled={pending}
                className={ui.cx(ui.btn, "bg-rose-600 text-white hover:bg-rose-500")}
              >
                {pending ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

/* ─────────────────────────── SubmissionsTab (DB-backed) ─────────────────────────── */

type SubRow = AdminSubmission;
type SubFilter = "SCHEDULED" | "PUBLISHED" | "REJECTED";

function SubLogo({ sub, size = "w-11 h-11" }: { sub: SubRow; size?: string }) {
  const src = imageSrc(sub.logoUrl);
  return (
    <div className={`${size} shrink-0 rounded-lg border border-hairline bg-surface overflow-hidden flex items-center justify-center text-xs font-bold text-ink-dim`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="w-full h-full object-cover" />
      ) : (
        sub.name.slice(0, 2).toUpperCase()
      )}
    </div>
  );
}

function TierPill({ sub }: { sub: SubRow }) {
  const tier = launchTierInfo(sub.details as Record<string, unknown> | null);
  const cls =
    tier.tone === "paid"
      ? "border-verified/40 text-verified bg-verified/10"
      : tier.tone === "pending"
        ? "border-signal/40 text-signal bg-signal-dim"
        : "border-hairline text-ink-dim";
  return <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 border rounded-sm whitespace-nowrap ${cls}`}>{tier.label}</span>;
}

function SubmissionsTab() {
  const [items, setItems] = useState<SubRow[]>([]);
  const [leadHours, setLeadHoursState] = useState(24);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<{ tone: "ok" | "err"; msg: string } | null>(null);
  const [filter, setFilter] = useState<SubFilter>("SCHEDULED");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [pending, startTransition] = useTransition();

  const refresh = React.useCallback(async () => {
    try {
      const [rows, lead] = await Promise.all([listSubmissions(), getDefaultLeadHours()]);
      setItems(rows);
      setLeadHoursState(lead);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const notify = (tone: "ok" | "err", msg: string) => {
    setFlash({ tone, msg });
    setTimeout(() => setFlash(null), 4500);
  };

  if (loading) {
    return <TabLoader label="Loading submissions queue..." />;
  }

  const scheduled = items.filter((s) => s.status === "SCHEDULED");
  const published = items.filter((s) => s.status === "PUBLISHED");
  const rejected = items.filter((s) => s.status === "REJECTED");
  const lists: Record<SubFilter, SubRow[]> = { SCHEDULED: scheduled, PUBLISHED: published, REJECTED: rejected };
  const visible = lists[filter];
  const previewSub = previewId ? items.find((s) => s.id === previewId) ?? null : null;

  const doPublish = (sub: SubRow) => {
    startTransition(async () => {
      try {
        await publishSubmissionNow(sub.id);
        notify("ok", `Published "${sub.name}". Launch email and broadcast are queued.`);
        setPreviewId(null);
        await refresh();
      } catch (e) {
        notify("err", `Publish failed: ${(e as Error).message}`);
      }
    });
  };

  const doReject = (sub: SubRow, reason: string) => {
    startTransition(async () => {
      try {
        await rejectSubmission(sub.id, reason);
        notify("ok", `Rejected "${sub.name}". Rejection email queued to ${sub.makerEmail}.`);
        setPreviewId(null);
        await refresh();
      } catch (e) {
        notify("err", String((e as Error).message));
      }
    });
  };

  const doDelete = (sub: SubRow) => {
    if (!confirm(`Permanently remove the submission "${sub.name}"? The maker is not notified.`)) return;
    startTransition(async () => {
      await deleteSubmission(sub.id);
      notify("ok", `Removed "${sub.name}".`);
      await refresh();
    });
  };

  const filters: { id: SubFilter; label: string; count: number }[] = [
    { id: "SCHEDULED", label: "Queue", count: scheduled.length },
    { id: "PUBLISHED", label: "Published", count: published.length },
    { id: "REJECTED", label: "Rejected", count: rejected.length },
  ];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full sm:w-auto p-0.5 border border-hairline rounded-lg bg-surface">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={[
                "h-8 px-2.5 sm:px-3 flex-1 sm:flex-none justify-center whitespace-nowrap rounded-md text-xs uppercase font-bold flex items-center gap-2 transition-colors cursor-pointer",
                filter === f.id ? "bg-void text-ink shadow-card border border-hairline" : "text-ink-dim hover:text-ink border border-transparent",
              ].join(" ")}
            >
              {f.label}
              <span
                className={[
                  "min-w-5 h-5 px-1 rounded-full text-[10px] tabular-nums flex items-center justify-center",
                  filter === f.id && f.id === "SCHEDULED" && f.count > 0 ? "bg-signal text-white" : "bg-raised text-ink-dim",
                ].join(" ")}
              >
                {f.count}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSettings((v) => !v)}
            title="Schedule settings"
            className={`h-8 px-3 whitespace-nowrap text-xs uppercase font-bold border rounded-md transition-colors cursor-pointer ${showSettings ? "border-ink text-ink" : "border-hairline text-ink-dim hover:text-ink"}`}
          >
            ⚙<span className="hidden sm:inline"> Schedule settings</span>
          </button>
          <button
            onClick={() => refresh()}
            className="h-8 px-3 whitespace-nowrap text-xs uppercase font-bold border border-hairline rounded-md text-ink-dim hover:text-ink hover:bg-raised transition-colors cursor-pointer"
          >
            ↻ Refresh
          </button>
          {filter === "SCHEDULED" && scheduled.length > 0 && (
            <button
              onClick={() => {
                if (!confirm(`Publish all ${scheduled.length} scheduled product(s) live right now?`)) return;
                startTransition(async () => {
                  try {
                    const res = await publishAllScheduledSubmissions();
                    notify("ok", `Published ${res.count} product${res.count === 1 ? "" : "s"}.`);
                    await refresh();
                  } catch (e) {
                    notify("err", `Publish failed: ${(e as Error).message}`);
                  }
                });
              }}
              disabled={pending}
              className="h-8 px-3 whitespace-nowrap text-xs uppercase font-bold rounded-md bg-signal text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
              title="Publish all scheduled products live at once"
            >
              ⚡ Publish all ({scheduled.length})
            </button>
          )}
        </div>
      </div>

      {showSettings && (
        <div className="border border-hairline rounded-lg bg-card p-4 flex flex-wrap items-center gap-3">
          <div className="text-xs uppercase text-ink-dim font-bold">Default lead time</div>
          <input
            type="number"
            min={0}
            value={leadHours}
            onChange={(e) => setLeadHoursState(Number(e.target.value) || 0)}
            className="w-20 h-8 px-2.5 text-sm bg-void border border-hairline rounded-md focus:outline-none focus:border-ink"
          />
          <span className="text-xs text-ink-dim">hours between submission and launch</span>
          <button
            onClick={() => {
              startTransition(async () => {
                await setDefaultLeadHours(leadHours);
                notify("ok", "Default schedule updated.");
              });
            }}
            disabled={pending}
            className="h-8 px-3 text-xs uppercase font-bold rounded-md bg-ink text-void disabled:opacity-40 cursor-pointer"
          >
            Save
          </button>
        </div>
      )}

      {flash && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-xs font-bold ${
            flash.tone === "ok" ? "border-verified/40 bg-verified/10 text-verified" : "border-signal/40 bg-signal-dim text-signal"
          }`}
        >
          {flash.msg}
        </div>
      )}

      {/* List */}
      {visible.length === 0 ? (
        <div className="border border-dashed border-hairline rounded-xl py-14 text-center">
          <div className="text-sm font-bold text-ink">
            {filter === "SCHEDULED" ? "Queue is clear" : filter === "PUBLISHED" ? "Nothing published yet" : "No rejected submissions"}
          </div>
          <div className="text-xs text-ink-dim mt-1">
            {filter === "SCHEDULED" ? "New submissions show up here for review." : "Submissions will appear here once processed."}
          </div>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((s) => (
            <li
              key={s.id}
              className="group border border-hairline rounded-xl bg-card hover:border-ink-faint transition-colors"
            >
              <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-5">
                {/* Identity — click to preview */}
                <button
                  type="button"
                  onClick={() => setPreviewId(s.id)}
                  className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <SubLogo sub={s} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-sans text-[15px] font-bold text-ink group-hover:text-signal transition-colors truncate">{s.name}</span>
                      <TierPill sub={s} />
                      {s.category?.name && <span className="text-[10px] uppercase font-bold text-ink-faint">{s.category.name}</span>}
                    </div>
                    <div className="font-sans text-sm text-ink-dim truncate mt-0.5">{s.tagline || "No tagline"}</div>
                    <div className="text-[11px] text-ink-faint mt-1 truncate">
                      {s.makerName} · {s.makerEmail} · submitted {new Date(s.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </button>

                {/* Status column */}
                {s.status === "SCHEDULED" && (
                  <div className="flex items-center gap-3 lg:w-[300px] shrink-0">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-bold text-ink-faint mb-1">Goes live (local time)</div>
                      <input
                        type="datetime-local"
                        value={toLocalInput(s.scheduledFor.toString())}
                        onChange={(e) => {
                          const iso = fromLocalInput(e.target.value);
                          if (!iso) return;
                          startTransition(async () => {
                            await updateSchedule(s.id, new Date(iso));
                            await refresh();
                          });
                        }}
                        className="h-8 px-2 text-xs bg-void border border-hairline rounded-md focus:outline-none focus:border-ink"
                      />
                    </div>
                    <div className="pt-4">
                      <SubmissionTimer target={s.scheduledFor.toString()} compact />
                    </div>
                  </div>
                )}
                {s.status === "PUBLISHED" && (
                  <div className="text-xs text-ink-dim lg:w-[300px] shrink-0">
                    Published {s.publishedAt ? new Date(s.publishedAt).toLocaleString() : ""}
                  </div>
                )}
                {s.status === "REJECTED" && (
                  <div className="text-xs text-ink-dim lg:w-[300px] shrink-0 min-w-0">
                    <span className="text-signal font-bold uppercase text-[10px]">Reason · </span>
                    <span className="line-clamp-2">{s.rejectionReason || "—"}</span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    onClick={() => setPreviewId(s.id)}
                    className="h-8 px-3 text-xs uppercase font-bold rounded-md border border-ink text-ink hover:bg-ink hover:text-void transition-colors cursor-pointer"
                  >
                    Preview
                  </button>
                  {s.status === "SCHEDULED" && (
                    <button
                      onClick={() => doPublish(s)}
                      disabled={pending}
                      className="h-8 px-3 text-xs uppercase font-bold rounded-md bg-signal text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      Publish now
                    </button>
                  )}
                  {s.status === "PUBLISHED" && (
                    <Link
                      href={`/product/${slugify(s.name)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      prefetch={false}
                      className="h-8 px-3 text-xs uppercase font-bold rounded-md border border-hairline text-ink-dim hover:text-ink flex items-center"
                    >
                      View ↗
                    </Link>
                  )}
                  {s.status !== "PUBLISHED" && (
                    <button
                      onClick={() => doDelete(s)}
                      disabled={pending}
                      title="Remove submission"
                      aria-label={`Remove ${s.name}`}
                      className="h-8 w-8 text-sm rounded-md border border-hairline text-ink-faint hover:text-signal hover:border-signal transition-colors cursor-pointer disabled:opacity-40"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {previewSub && (
        <SubmissionPreview
          sub={previewSub}
          busy={pending}
          onClose={() => setPreviewId(null)}
          onPublish={() => doPublish(previewSub)}
          onReject={(reason) => doReject(previewSub, reason)}
        />
      )}
    </div>
  );
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/* ─────────────────────────── FeaturedTab (DB-backed) ─────────────────────────── */

function SlotEditor({
  title,
  help,
  position,
  slots,
  refresh,
}: {
  title: string;
  help: string;
  position: "FEATURED" | "ROTATING";
  slots: UISlot[];
  refresh: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [url, setUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [pending, startTransition] = useTransition();

  // State for modifying existing listings
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTagline, setEditTagline] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [editPosition, setEditPosition] = useState<"FEATURED" | "ROTATING">(position);

  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const addFileInputRef = useRef<HTMLInputElement | null>(null);

  const paid = slots.filter((s) => s.kind === "PAID");
  const custom = slots.filter((s) => s.kind === "CUSTOM");
  const total = paid.length + custom.length;
  const canAdd = !pending;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (v: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      alert("Please select an image under 2MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setter(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const add = () => {
    if (!name.trim() || !canAdd) return;
    startTransition(async () => {
      await addCustomSlot({
        position,
        name: name.trim(),
        tagline: tagline.trim(),
        url: url.trim(),
        logoUrl: logoUrl.trim(),
      });
      setName("");
      setTagline("");
      setUrl("");
      setLogoUrl("");
      await refresh();
    });
  };

  const startEditing = (s: UISlot) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditTagline(s.tagline || "");
    setEditUrl(s.url === "#" ? "" : s.url);
    setEditLogoUrl(s.logoUrl || "");
    setEditPosition(s.position === "RAIL" ? position : s.position);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditName("");
    setEditTagline("");
    setEditUrl("");
    setEditLogoUrl("");
  };

  const saveEdit = () => {
    if (!editingId || !editName.trim()) return;
    startTransition(async () => {
      await updateSlot({
        id: editingId,
        name: editName.trim(),
        tagline: editTagline.trim(),
        url: editUrl.trim(),
        logoUrl: editLogoUrl.trim(),
        position: editPosition,
      });
      setEditingId(null);
      await refresh();
    });
  };

  return (
    <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2.5 flex-wrap gap-2">
        <div className="text-xs uppercase text-ink-dim font-bold">
          {title}{" "}
          <span className="text-ink">({total})</span>{" "}
          <span className="text-ink-dim">— {custom.length} custom (unlimited)</span>
        </div>
        <div className="text-xs uppercase text-ink-dim font-bold">
          {help} · <span className="text-ink">{paid.length}</span> paid ·{" "}
          <span className="text-ink">{custom.length}</span> custom
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className={ui.cx(ui.table, "min-w-[760px]")}>
        <thead>
          <tr>
            <th className={ui.cx(ui.th, "w-8")}>#</th>
            <th className={ui.th}>Logo & Product</th>
            <th className={ui.th}>Tagline</th>
            <th className={ui.th}>Link</th>
            <th className={ui.th}>Source</th>
            <th className={ui.cx(ui.th, "text-right")}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {paid.map((s, i) =>
            editingId === s.id ? (
              <tr key={s.id} className={ui.tr}>
                <td colSpan={6} className={ui.td}>
                  <div className="rounded-lg border border-signal/30 bg-surface/60 p-3.5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-bold text-signal tracking-wider flex items-center gap-1.5">
                        <span>✎</span> Modify Listing & Logo · #{i + 1} ({s.kind})
                      </span>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={pending}
                        className="text-xs uppercase font-bold text-ink-dim hover:text-ink disabled:opacity-40"
                      >
                        ✕ Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Product Name *</label>
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Product Name"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Tagline</label>
                        <input
                          value={editTagline}
                          onChange={(e) => setEditTagline(e.target.value)}
                          placeholder="Tagline"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Destination URL</label>
                        <input
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          placeholder="https://… or /product/…"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Logo URL or Upload</label>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-md border border-hairline bg-void flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                            {editLogoUrl ? (
                              <img src={editLogoUrl} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              editName.substring(0, 2).toUpperCase() || "?"
                            )}
                          </div>
                          <input
                            value={editLogoUrl}
                            onChange={(e) => setEditLogoUrl(e.target.value)}
                            placeholder="https://… or upload"
                            disabled={pending}
                            className={ui.cx(ui.input, "flex-1 min-w-0")}
                          />
                          <input
                            type="file"
                            ref={editFileInputRef}
                            onChange={(e) => handleFileUpload(e, setEditLogoUrl)}
                            accept="image/*"
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => editFileInputRef.current?.click()}
                            disabled={pending}
                            className={ui.cx(ui.btnSm, ui.secondary, "shrink-0")}
                            title="Upload logo from file"
                          >
                            Upload
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-xs uppercase text-ink-dim font-bold">Position:</label>
                        <select
                          value={editPosition}
                          onChange={(e) => setEditPosition(e.target.value as "FEATURED" | "ROTATING")}
                          disabled={pending}
                          className={ui.cx(ui.input, "cursor-pointer")}
                        >
                          <option value="FEATURED">FEATURED (Top marquee strip)</option>
                          <option value="ROTATING">ROTATING (Header floaters)</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          disabled={pending}
                          className={ui.cx(ui.btn, ui.secondary)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          disabled={pending || !editName.trim()}
                          className={ui.cx(ui.btn, ui.primary)}
                        >
                          {pending ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={s.id} className={ui.tr}>
                <td className={ui.cx(ui.td, "text-ink-dim tabular-nums text-xs")}>{i + 1}</td>
                <td className={ui.td}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-md border border-hairline bg-void flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                      {s.logoUrl ? (
                        <img src={s.logoUrl} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        s.name.substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <span className="font-bold">{s.name}</span>
                  </div>
                </td>
                <td className={ui.cx(ui.td, "text-xs text-ink-dim truncate max-w-[240px]")}>{s.tagline}</td>
                <td className={ui.td}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-ink-dim hover:text-signal underline-offset-2 hover:underline"
                  >
                    {s.url.replace(/^https?:\/\//, "")} ↗
                  </a>
                </td>
                <td className={ui.td}>
                  <span className={ui.pill("good")}>
                    PAID
                  </span>
                  {s.subscription && (
                    <div className="text-xs text-ink-dim mt-0.5">
                      {s.subscription.userName} · ${s.subscription.price}/mo
                    </div>
                  )}
                </td>
                <td className={ui.cx(ui.td, "text-right whitespace-nowrap")}>
                  <button
                    onClick={() => startEditing(s)}
                    disabled={pending}
                    className={ui.cx(ui.btnSm, ui.secondary)}
                    title="Modify listing & logo"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            )
          )}
          {custom.map((c, i) =>
            editingId === c.id ? (
              <tr key={c.id} className={ui.tr}>
                <td colSpan={6} className={ui.td}>
                  <div className="rounded-lg border border-signal/30 bg-surface/60 p-3.5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-bold text-signal tracking-wider flex items-center gap-1.5">
                        <span>✎</span> Modify Listing & Logo · #{paid.length + i + 1} ({c.kind})
                      </span>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={pending}
                        className="text-xs uppercase font-bold text-ink-dim hover:text-ink disabled:opacity-40"
                      >
                        ✕ Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Product Name *</label>
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Product Name"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Tagline</label>
                        <input
                          value={editTagline}
                          onChange={(e) => setEditTagline(e.target.value)}
                          placeholder="Tagline"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Destination URL</label>
                        <input
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          placeholder="https://… or /product/…"
                          disabled={pending}
                          className={ui.cx(ui.input, "w-full")}
                        />
                      </div>
                      <div>
                        <label className={ui.cx(ui.label, "mb-1.5")}>Logo URL or Upload</label>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-md border border-hairline bg-void flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                            {editLogoUrl ? (
                              <img src={editLogoUrl} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              editName.substring(0, 2).toUpperCase() || "?"
                            )}
                          </div>
                          <input
                            value={editLogoUrl}
                            onChange={(e) => setEditLogoUrl(e.target.value)}
                            placeholder="https://… or upload"
                            disabled={pending}
                            className={ui.cx(ui.input, "flex-1 min-w-0")}
                          />
                          <input
                            type="file"
                            ref={editFileInputRef}
                            onChange={(e) => handleFileUpload(e, setEditLogoUrl)}
                            accept="image/*"
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => editFileInputRef.current?.click()}
                            disabled={pending}
                            className={ui.cx(ui.btnSm, ui.secondary, "shrink-0")}
                            title="Upload logo from file"
                          >
                            Upload
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-xs uppercase text-ink-dim font-bold">Position:</label>
                        <select
                          value={editPosition}
                          onChange={(e) => setEditPosition(e.target.value as "FEATURED" | "ROTATING")}
                          disabled={pending}
                          className={ui.cx(ui.input, "cursor-pointer")}
                        >
                          <option value="FEATURED">FEATURED (Top marquee strip)</option>
                          <option value="ROTATING">ROTATING (Header floaters)</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          disabled={pending}
                          className={ui.cx(ui.btn, ui.secondary)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          disabled={pending || !editName.trim()}
                          className={ui.cx(ui.btn, ui.primary)}
                        >
                          {pending ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={c.id} className={ui.tr}>
                <td className={ui.cx(ui.td, "text-ink-dim tabular-nums text-xs")}>{paid.length + i + 1}</td>
                <td className={ui.td}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-md border border-hairline bg-void flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                      {c.logoUrl ? (
                        <img src={c.logoUrl} alt={c.name} className="w-full h-full object-cover" />
                      ) : (
                        c.name.substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <span className="font-bold">{c.name}</span>
                  </div>
                </td>
                <td className={ui.cx(ui.td, "text-xs text-ink-dim truncate max-w-[240px]")}>{c.tagline}</td>
                <td className={ui.td}>
                  {c.url && c.url !== "#" ? (
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-xs text-ink-dim hover:text-signal underline-offset-2 hover:underline"
                    >
                      {c.url.replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    <span className="text-xs text-ink-dim">—</span>
                  )}
                </td>
                <td className={ui.td}>
                  <span className={ui.pill("signal")}>
                    CUSTOM
                  </span>
                </td>
                <td className={ui.cx(ui.td, "text-right whitespace-nowrap")}>
                  <button
                    onClick={() => startEditing(c)}
                    disabled={pending}
                    className={ui.cx(ui.btnSm, ui.secondary, "mr-1")}
                    title="Modify listing & logo"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => startTransition(async () => { await reorderSlot(c.id, -1); await refresh(); })}
                    disabled={i === 0 || pending}
                    className={ui.cx(ui.btnSm, ui.secondary, "mr-1")}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => startTransition(async () => { await reorderSlot(c.id, 1); await refresh(); })}
                    disabled={i === custom.length - 1 || pending}
                    className={ui.cx(ui.btnSm, ui.secondary, "mr-1")}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => startTransition(async () => { await removeCustomSlot(c.id); await refresh(); })}
                    disabled={pending}
                    className={ui.cx(ui.btnSm, ui.secondary)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            )
          )}
          {total === 0 && (
            <tr>
              <td colSpan={6} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                No placements yet — either wait for a paid slot or add a custom one below.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>

      {/* Add Custom Slot Input Strip */}
      <div className="border-t border-hairline p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.5fr_2fr_2fr_1.8fr_auto] gap-2.5 items-center">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Product name *"
          disabled={!canAdd}
          className={ui.cx(ui.input, "w-full min-w-0")}
        />
        <input
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Tagline"
          disabled={!canAdd}
          className={ui.cx(ui.input, "w-full min-w-0")}
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Destination URL (https://…)"
          disabled={!canAdd}
          className={ui.cx(ui.input, "w-full min-w-0")}
        />
        <div className="flex items-center gap-1.5">
          <input
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="Logo URL or upload"
            disabled={!canAdd}
            className={ui.cx(ui.input, "flex-1 min-w-0")}
          />
          <input
            type="file"
            ref={addFileInputRef}
            onChange={(e) => handleFileUpload(e, setLogoUrl)}
            accept="image/*"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => addFileInputRef.current?.click()}
            disabled={!canAdd}
            className={ui.cx(ui.btnSm, ui.secondary, "shrink-0")}
            title="Upload logo file"
          >
            Upload
          </button>
        </div>
        <button
          onClick={add}
          disabled={!canAdd || !name.trim() || pending}
          className={ui.cx(ui.btn, ui.primary, "shrink-0")}
        >
          + Add custom
        </button>
      </div>
    </div>
  );
}

function FeaturedTab() {
  const [featured, setFeatured] = useState<UISlot[]>([]);
  const [rotating, setRotating] = useState<UISlot[]>([]);
  const [rail, setRail] = useState<UISlot[]>([]);
  const [loading, setLoading] = useState(true);
  const refresh = React.useCallback(async () => {
    try {
      const [f, r, s] = await Promise.all([listSlots("FEATURED"), listSlots("ROTATING"), listSlots("RAIL")]);
      setFeatured(f);
      setRotating(r);
      setRail(s);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  if (loading) {
    return <TabLoader label="Loading featured & rotating slots..." />;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-dim leading-relaxed max-w-3xl">
        Paid placements come in automatically when a payment is confirmed: $5 buys the Featured ticker, $10 buys
        the ticker and the rotating Spotlight, and sidebar Spotlight bookings are $1 per 3 days. Custom entries
        here are for partners or house ads.
      </p>
      <SlotEditor
        title="Top featured"
        help="Marquee strip · rotates every 15s"
        position="FEATURED"
        slots={featured}
        refresh={refresh}
      />
      <SlotEditor
        title="Rotating floaters"
        help="Header carousel · 4 visible, cycles in pairs every 15s"
        position="ROTATING"
        slots={rotating}
        refresh={refresh}
      />
      <RailBookings slots={rail} />
    </div>
  );
}

/** Sidebar Spotlight bookings ($1 per 3 days). Read only: they are created
 *  by payments or free admin bookings, shown 4 at a time and rotated every 15s when there are more. */
function RailBookings({ slots }: { slots: UISlot[] }) {
  const [now] = useState(() => Date.now());
  const rows = [...slots].sort(
    (a, b) => new Date(b.subscription?.expiresAt ?? 0).getTime() - new Date(a.subscription?.expiresAt ?? 0).getTime()
  );
  const live = rows.filter((s) => s.subscription?.expiresAt && new Date(s.subscription.expiresAt).getTime() > now);
  return (
    <section className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
      <SectionTitle action={<span className="text-xs text-ink-faint">{live.length} live, 4 shown at a time</span>}>
        Sidebar spotlight
      </SectionTitle>
      {rows.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-ink-dim">No bookings yet. Makers book at /spotlight/book for $1 per 3 days.</div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-ink-dim">Product</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-ink-dim">Booked by</th>
              <th className="px-4 py-2.5 text-right text-xs font-medium text-ink-dim">Paid</th>
              <th className="px-4 py-2.5 text-right text-xs font-medium text-ink-dim">Ends</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const ends = s.subscription?.expiresAt ? new Date(s.subscription.expiresAt) : null;
              const ended = !ends || ends.getTime() <= now;
              return (
                <tr key={s.id} className={`border-t border-hairline ${ended ? "text-ink-faint" : "text-ink"}`}>
                  <td className="px-4 py-2.5 font-medium truncate max-w-[220px]">{s.name}</td>
                  <td className="px-4 py-2.5 text-ink-dim truncate max-w-[180px]">{s.subscription?.userName ?? ""}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{s.subscription?.free ? "Free" : `$${s.subscription?.price ?? 0}`}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{ends ? (ended ? "Ended" : ends.toLocaleDateString()) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* ─────────────────────────── CategoriesTab (DB-backed) ─────────────────────────── */

function CategoriesTab() {
  const [cats, setCats] = useState<Array<{ id: string; slug: string; name: string }>>([]);
  const [newName, setNewName] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();

  const refresh = React.useCallback(async () => {
    try {
      setCats(await listCategories());
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  if (loading) {
    return <TabLoader label="Loading category taxonomy..." />;
  }

  const submit = () => {
    if (!newName.trim()) return;
    startTransition(async () => {
      await addCategory(newName);
      setNewName("");
      await refresh();
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-dim leading-relaxed">
        Categories the submit form shows to users. Additions appear in the{" "}
        <span className="text-ink font-bold">/submit</span> dropdown immediately (revalidatePath is
        triggered server-side). Removing a category does not affect products already tagged
        with it.
      </p>

      <div className="rounded-xl border border-hairline bg-card shadow-card p-3 flex flex-wrap gap-2 items-center">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="New category name (e.g. Robotics & Automation)"
          className={ui.cx(ui.input, "flex-1 min-w-[220px]")}
        />
        <button
          onClick={submit}
          disabled={!newName.trim() || pending}
          className={ui.cx(ui.btn, ui.primary)}
        >
          + Add category
        </button>
      </div>

      <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
        <SectionTitle>Categories ({cats.length})</SectionTitle>
        <ul>
          {cats.map((c) => (
            <li
              key={c.id}
              className="px-3.5 py-2.5 text-sm border-t border-hairline first:border-t-0 flex items-center justify-between gap-2"
            >
              <span className="min-w-0 truncate">
                <span className="font-bold">{c.name}</span>
                <span className="text-ink-dim ml-2 text-xs">{c.slug}</span>
              </span>
              <button
                onClick={() => startTransition(async () => { await removeCategory(c.id); await refresh(); })}
                disabled={pending}
                className={ui.cx(ui.btnSm, ui.secondary, "shrink-0")}
              >
                Remove
              </button>
            </li>
          ))}
          {cats.length === 0 && (
            <li className="px-3 py-4 text-center text-ink-dim text-sm">No categories.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

/* ─────────────────────────── ModerationTab (DB-backed) ─────────────────────────── */

type FlaggedRow = Awaited<ReturnType<typeof listFlaggedComments>>[number];

function ModerationTab() {
  const [items, setItems] = useState<FlaggedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  const refresh = React.useCallback(async () => {
    try {
      setItems(await listFlaggedComments());
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  if (loading) {
    return <TabLoader label="Loading moderation queue..." />;
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-dim leading-relaxed">
        Every flagged comment on a published product page lands here. Deleting sets
        `isDeleted=true` and drops it from the thread. Dismissing marks all open flags as
        DISMISSED and leaves the comment visible.
      </p>
      <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
        <SectionTitle>Flagged comments ({items.length})</SectionTitle>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[760px]")}>
          <thead>
            <tr>
              <th className={ui.th}>Author</th>
              <th className={ui.th}>Body</th>
              <th className={ui.th}>Product</th>
              <th className={ui.th}>Reported by</th>
              <th className={ui.th}>When</th>
              <th className={ui.cx(ui.th, "text-right")}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className={ui.cx(ui.tr, "align-top")}>
                <td className={ui.td}>
                  <div className="font-bold">{c.user.name || c.user.username}</div>
                  <div className="text-xs text-ink-dim">@{c.user.username}</div>
                </td>
                <td className={ui.cx(ui.td, "max-w-[320px]")}>
                  <div className="text-sm whitespace-pre-wrap">{c.body}</div>
                </td>
                <td className={ui.td}>
                  <Link
                    href={`/product/${c.product.slug}#comments`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs uppercase font-bold underline underline-offset-2 hover:text-signal"
                  >
                    {c.product.slug} ↗
                  </Link>
                </td>
                <td className={ui.cx(ui.td, "text-ink-dim text-xs")}>
                  {c.flags.length > 0 ? c.flags[0].raisedBy.email : "—"}
                </td>
                <td className={ui.cx(ui.td, "text-ink-dim tabular-nums whitespace-nowrap text-xs")}>
                  {c.createdAt.toString().replace("T", " ").slice(0, 19)}
                </td>
                <td className={ui.cx(ui.td, "text-right whitespace-nowrap")}>
                  <button
                    onClick={() => startTransition(async () => { await dismissFlags(c.id); await refresh(); })}
                    disabled={pending}
                    className={ui.cx(ui.btnSm, ui.secondary, "mr-1")}
                  >
                    Dismiss flag
                  </button>
                  <button
                    onClick={() => startTransition(async () => { await deleteFlaggedComment(c.id); await refresh(); })}
                    disabled={pending}
                    className={ui.cx(ui.btnSm, ui.primary)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                  Nothing to review. All threads are clean.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    </div>
  );
}

/* ─────────────────────────── FounderTab ─────────────────────────── */

function FounderTab({ session }: { session: UserSession }) {
  // The admin's own handle drives the founder URL — never slugify(name), which
  // fuzzy-matches other users when a display name collides. session.handle is
  // the canonical @username kept in sync with /api/me.
  const founderSlug = (session.handle || "").replace(/^@/, "").trim();

  const [myProducts, setMyProducts] = useState<MyProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    listMyProducts()
      .then((rows) => {
        if (!cancelled) setMyProducts(rows);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load products");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const statusStyle = (status: MyProduct["status"]) => {
    switch (status) {
      case "LIVE":
        return "border-verified/50 text-verified bg-verified/10";
      case "SCHEDULED":
        return "border-signal/50 text-signal bg-signal/10";
      case "DRAFT":
        return "border-hairline text-ink-dim bg-surface";
      case "REJECTED":
        return "border-signal text-signal bg-signal/20";
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-hairline bg-card shadow-card p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-ink text-surface flex items-center justify-center text-base font-bold shrink-0 overflow-hidden border border-hairline relative">
              {session.image ? (
                <img
                  src={session.image}
                  alt={session.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                session.avatar
              )}
            </div>
            <div className="leading-tight">
              <div className="text-base font-bold">{session.name}</div>
              <div className="text-xs text-ink-dim">
                {session.handle} · {session.email}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/founder/${founderSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={ui.cx(ui.btn, ui.secondary)}
            >
              ◆ View founder page ↗
            </Link>
            <Link
              href="/profile"
              target="_blank"
              rel="noopener noreferrer"
              className={ui.cx(ui.btn, ui.secondary)}
            >
              ⚙ Edit profile ↗
            </Link>
            <Link
              href="/submit"
              target="_blank"
              rel="noopener noreferrer"
              className={ui.cx(ui.btn, ui.primary)}
            >
              + Submit product ↗
            </Link>
          </div>
        </div>
        <p className="text-xs text-ink-dim mt-3 leading-relaxed">
          As admin you can also act as a founder. Submitted products from this account behave
          like any other submission and appear in the moderation queue.
        </p>
      </div>

      <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
        <SectionTitle>My products ({myProducts.length})</SectionTitle>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[640px]")}>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>Loading your products…</td>
              </tr>
            )}
            {!loading && loadError && (
              <tr>
                <td colSpan={6} className={ui.cx(ui.td, "text-center text-signal text-sm")}>{loadError}</td>
              </tr>
            )}
            {!loading && !loadError && myProducts.map((p) => (
              <tr key={p.id} className={ui.tr}>
                <td className={ui.cx(ui.td, "font-bold")}>{p.name}</td>
                <td className={ui.cx(ui.td, "text-xs text-ink-dim truncate max-w-[260px]")}>{p.tagline}</td>
                <td className={ui.cx(ui.td, "uppercase text-xs font-bold text-ink-dim")}>{p.category}</td>
                <td className={ui.td}>
                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 border ${statusStyle(p.status)}`}>
                    {p.status}
                  </span>
                </td>
                <td className={ui.cx(ui.td, "tabular-nums text-right font-bold")}>{p.status === "LIVE" ? p.votes : "—"}</td>
                <td className={ui.cx(ui.td, "text-right")}>
                  {p.status === "LIVE" && p.slug ? (
                    <Link
                      href={`/product/${p.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs uppercase font-bold underline underline-offset-2 hover:text-signal"
                    >
                      view ↗
                    </Link>
                  ) : (
                    <span className="text-xs text-ink-faint uppercase">—</span>
                  )}
                </td>
              </tr>
            ))}
            {!loading && !loadError && myProducts.length === 0 && (
              <tr>
                <td colSpan={6} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                  No products yet. Submit your first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    </div>
  );
}

/* ─────────────────────────── EmailsTab (DB-backed) ─────────────────────────── */

type EmailRow = Awaited<ReturnType<typeof listEmailLog>>[number];

function EmailsTab({ session }: { session: UserSession }) {
  const [templateId, setTemplateId] = useState<EmailTemplateId>("welcome");
  const [to, setTo] = useState("");
  const [vars, setVars] = useState<TemplateVars>({
    userName: session.name,
    productName: "Synthwave",
    productSlug: "synthwave",
    rank: 1,
    period: "daily",
    revenueLabel: "$4.2k MRR",
    slotExpiresOn: "Aug 20, 2026",
    customBody: "",
  });
  const [log, setLog] = useState<EmailRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const refresh = React.useCallback(async () => {
    try {
      setLog(await listEmailLog(100));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  if (loading) {
    return <TabLoader label="Loading email dispatch logs & templates..." />;
  }

  const tpl = getTemplate(templateId);
  const subject = tpl.subject(vars);
  const html = tpl.render(vars);

  const send = () => {
    if (!to.trim()) {
      setStatus("Recipient required.");
      return;
    }
    startTransition(async () => {
      try {
        await sendOne({ templateId, to: to.trim(), vars });
        setStatus(`Queued → ${to} (${tpl.name})`);
        setTo("");
        await refresh();
      } catch (e) {
        setStatus(String((e as Error).message));
      }
      setTimeout(() => setStatus(null), 3500);
    });
  };

  const sendAll = () => {
    startTransition(async () => {
      try {
        const n = await broadcastToAllUsers({ templateId, vars });
        setStatus(`Broadcast queued to ${n} users.`);
        await refresh();
      } catch (e) {
        setStatus(String((e as Error).message));
      }
      setTimeout(() => setStatus(null), 3500);
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
          <SectionTitle>Compose</SectionTitle>
          <div className="p-3.5 space-y-3">
            <ThemedSelect
              label="Template"
              value={templateId}
              onChange={(v) => setTemplateId(v as EmailTemplateId)}
              options={TEMPLATES.map((t) => ({ value: t.id, label: t.name, hint: t.trigger }))}
            />
            <p className="text-xs text-ink-dim">{tpl.description}</p>

            <label className={ui.cx(ui.label, "mb-1.5")}>
              To
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="user@example.com"
                className={ui.cx(ui.input, "mt-1 w-full")}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <VarInput label="User name" value={vars.userName} onChange={(v) => setVars({ ...vars, userName: v })} />
              <VarInput label="Product name" value={vars.productName} onChange={(v) => setVars({ ...vars, productName: v })} />
              <VarInput label="Product slug" value={vars.productSlug} onChange={(v) => setVars({ ...vars, productSlug: v })} />
              <VarInput label="Rank" value={String(vars.rank ?? "")} onChange={(v) => setVars({ ...vars, rank: Number(v) || undefined })} />
              <ThemedSelect
                label="Period"
                value={vars.period ?? "daily"}
                onChange={(v) => setVars({ ...vars, period: v as TemplateVars["period"] })}
                options={[
                  { value: "daily", label: "Daily" },
                  { value: "weekly", label: "Weekly" },
                  { value: "monthly", label: "Monthly" },
                ]}
              />
              <VarInput label="Slot expires" value={vars.slotExpiresOn} onChange={(v) => setVars({ ...vars, slotExpiresOn: v })} />
            </div>

            {templateId === "custom-broadcast" && (
              <label className={ui.cx(ui.label, "mb-1.5")}>
                Body
                <textarea
                  value={vars.customBody ?? ""}
                  onChange={(e) => setVars({ ...vars, customBody: e.target.value })}
                  rows={5}
                  className={ui.cx(ui.textarea, "mt-1 w-full")}
                />
              </label>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={send}
                disabled={pending}
                className={ui.cx(ui.btn, ui.primary)}
              >
                ✉ Send test
              </button>
              <button
                onClick={sendAll}
                disabled={pending}
                className={ui.cx(ui.btn, ui.primary)}
              >
                ⚡ Broadcast to all users
              </button>
              <span className="text-xs text-ink-dim self-center">
                From: {session.email}
              </span>
            </div>
            {status && (
              <div className="rounded-xl border border-hairline bg-card shadow-card text-xs text-ink px-2.5 py-1.5 font-bold">{status}</div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
            <div className="text-xs uppercase text-ink-dim font-bold">Preview</div>
            <div className="text-xs text-ink-dim truncate max-w-[60%]" title={subject}>
              subject: <span className="text-ink font-bold">{subject}</span>
            </div>
          </div>
          <iframe title="email-preview" srcDoc={html} className="w-full h-[560px] bg-white" />
        </div>
      </div>

      <div className="rounded-xl border border-hairline bg-card shadow-card overflow-hidden">
        <SectionTitle>Send log ({log.length})</SectionTitle>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[680px]")}>
          <thead>
            <tr>
              <th className={ui.th}>Sent at</th>
              <th className={ui.th}>To</th>
              <th className={ui.th}>Template</th>
              <th className={ui.th}>Subject</th>
              <th className={ui.cx(ui.th, "text-right")}>Status</th>
            </tr>
          </thead>
          <tbody>
            {log.map((e) => (
              <tr key={e.id} className={ui.tr}>
                <td className={ui.cx(ui.td, "text-ink-dim tabular-nums text-xs")}>
                  {(e.sentAt ?? e.createdAt).toString().replace("T", " ").slice(0, 19)}
                </td>
                <td className={ui.cx(ui.td, "text-xs")}>{e.toEmail}</td>
                <td className={ui.cx(ui.td, "uppercase text-xs font-bold")}>{e.templateId}</td>
                <td className={ui.cx(ui.td, "text-ink-dim truncate max-w-[300px] text-xs")}>{e.subject}</td>
                <td className={ui.cx(ui.td, "text-right uppercase text-xs font-bold text-signal")}>{e.status}</td>
              </tr>
            ))}
            {log.length === 0 && (
              <tr>
                <td colSpan={5} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                  No emails sent yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    </div>
  );
}

function VarInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  return (
    <label className={ui.cx(ui.label, "mb-1.5")}>
      {label}
      <input
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className={ui.cx(ui.input, "mt-1 w-full")}
      />
    </label>
  );
}

/* ─────────────────────────── AutomationTab (DB-backed) ─────────────────────────── */

function AutomationTab() {
  const [rules, setRules] = useState<Array<{ id: string; templateId: string; trigger: string; enabled: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  const refresh = React.useCallback(async () => {
    try {
      setRules((await listAutomationRules()) as any);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  if (loading) {
    return <TabLoader label="Loading automation triggers & event rules..." />;
  }

  return (
    <div className="space-y-4">
      <SchedulerPanel />
      <p className="text-xs text-ink-dim leading-relaxed">
        Automated emails are queued as background jobs when the matching event occurs. Toggling a
        rule off suppresses the automatic send (the job checks{" "}
        <span className="text-ink font-bold">isAutomationEnabled</span> before dispatching and logs it
        as SKIPPED). Manual sends from the Compose tab always work regardless.
      </p>
      <div className="rounded-xl border border-hairline bg-card shadow-card overflow-x-auto">
        <table className={ui.cx(ui.table, "min-w-[720px]")}>
          <thead>
            <tr>
              <th className={ui.th}>Template</th>
              <th className={ui.th}>Trigger</th>
              <th className={ui.th}>Description</th>
              <th className={ui.cx(ui.th, "text-right")}>Auto-send</th>
            </tr>
          </thead>
          <tbody>
            {TEMPLATES.map((t) => {
              const rule = rules.find((r) => r.templateId === t.id);
              const on = rule ? rule.enabled : true;
              return (
                <tr key={t.id} className={ui.tr}>
                  <td className={ui.cx(ui.td, "font-bold")}>{t.name}</td>
                  <td className={ui.cx(ui.td, "uppercase text-xs font-bold text-ink-dim")}>{t.trigger}</td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{t.description}</td>
                  <td className={ui.cx(ui.td, "text-right")}>
                    <button
                      onClick={() => startTransition(async () => { await setAutomationEnabled(t.id, !on); await refresh(); })}
                      disabled={pending}
                      className={[
                        "text-xs uppercase font-bold px-3 py-1 border transition-colors disabled:opacity-40",
                        on ? "border-ink bg-ink text-surface" : "border-hairline text-ink-dim hover:text-ink",
                      ].join(" ")}
                    >
                      {on ? "ON" : "OFF"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── RevenueTab ─────────────────────────── */

function RevenueTab() {
  const [data, setData] = useState<AdminRevenueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await getAdminRevenueData();
      setData(result);
    } catch (err: any) {
      setError(err?.message || "Failed to load revenue data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-hairline bg-card shadow-card p-3.5 animate-pulse">
              <div className="h-3 w-20 bg-hairline mb-2" />
              <div className="h-7 w-16 bg-hairline" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-hairline bg-card shadow-card p-8 text-center text-ink-dim text-sm">
          Loading revenue data from database…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-signal/30 bg-signal/5 p-5 text-sm">
        <div className="font-bold text-signal uppercase text-xs mb-1">Error Loading Revenue</div>
        <div className="text-ink-dim">{error}</div>
        <button
          onClick={fetchData}
          className={ui.cx(ui.btn, ui.secondary, "mt-3")}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { stats, purchases, activeSlots, revenueConnections } = data;
  const fmtCents = (c: number) => `$${(c / 100).toFixed(2)}`;
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  const statusColor = (s: string) => {
    switch (s.toUpperCase()) {
      case "PAID": return "text-verified";
      case "PENDING": return "text-amber-500";
      case "REFUNDED": return "text-ink-dim";
      case "FAILED": return "text-signal";
      default: return "text-ink-dim";
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Summary Stats ── */}
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase font-bold text-ink-dim">Platform Revenue & Subscriptions</div>
        <button
          onClick={fetchData}
          className={ui.cx(ui.btnSm, ui.secondary)}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat
          label="Platform Revenue"
          value={fmtCents(stats.totalPlatformRevenueCents)}
          hint={`${purchases.filter((p) => p.status === "PAID" && !p.isFree).length} paid purchases`}
        />
        <Stat
          label="Active Placements"
          value={stats.activeSubscriptions}
          hint="featured + spotlight slots"
        />
        <Stat
          label="Pending Payments"
          value={stats.pendingPayments}
          hint="awaiting confirmation"
        />
        <Stat
          label="Verified MRR"
          value={stats.totalVerifiedMrrCents > 0 ? fmtCents(stats.totalVerifiedMrrCents) : "$0"}
          hint={`${stats.verifiedConnections} connections · ${stats.totalProviders} providers`}
        />
      </div>

      {/* ── Section 1: Purchase History ── */}
      <div className={ui.cardList}>
        <div className="px-4 py-3 border-b border-hairline text-[11px] uppercase tracking-wider text-ink-dim font-bold">
          Purchase History ({purchases.length})
        </div>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[800px]")}>
            <thead>
              <tr>
                <th className={ui.th}>User</th>
                <th className={ui.th}>Email</th>
                <th className={ui.cx(ui.th, "text-right")}>Amount</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Placement</th>
                <th className={ui.th}>Date</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id} className={ui.tr}>
                  <td className={ui.cx(ui.td, "font-bold")}>{p.userName}</td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{p.userEmail}</td>
                  <td className={ui.cx(ui.td, "tabular-nums text-right font-bold")}>{p.isFree ? "Free" : fmtCents(p.amountCents)}</td>
                  <td className={`px-3 py-2.5 uppercase text-xs font-bold ${p.isFree ? "text-ink-dim" : statusColor(p.status)}`}>{p.isFree ? "Admin, free" : p.status}</td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>
                    {p.slots.length > 0
                      ? p.slots.map((s) => `${s.position}${s.productName ? ` · ${s.productName}` : ""}`).join(", ")
                      : "—"}
                  </td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{fmtDate(p.createdAt)}</td>
                </tr>
              ))}
              {purchases.length === 0 && (
                <tr>
                  <td colSpan={6} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                    No purchases recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Section 2: Active Placement Slots ── */}
      <div className={ui.cardList}>
        <div className="px-4 py-3 border-b border-hairline text-[11px] uppercase tracking-wider text-ink-dim font-bold">
          Active Placement Slots ({activeSlots.length})
        </div>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[860px]")}>
            <thead>
              <tr>
                <th className={ui.th}>Product</th>
                <th className={ui.th}>Owner</th>
                <th className={ui.th}>Tier</th>
                <th className={ui.th}>Position</th>
                <th className={ui.cx(ui.th, "text-right")}>Price</th>
                <th className={ui.th}>Days Left</th>
                <th className={ui.th}>Expires</th>
              </tr>
            </thead>
            <tbody>
              {activeSlots.map((s) => (
                <tr key={s.id} className={ui.tr}>
                  <td className={ui.cx(ui.td, "font-bold")}>
                    {s.productSlug ? (
                      <Link href={`/product/${s.productSlug}`} className="hover:text-signal transition-colors">
                        {s.productName || "—"}
                      </Link>
                    ) : (
                      s.productName || "—"
                    )}
                  </td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{s.ownerName || "—"}</td>
                  <td className={ui.cx(ui.td, "text-xs font-bold uppercase")}>{s.tierName}</td>
                  <td className={ui.cx(ui.td, "text-xs uppercase text-ink-dim")}>{s.position}</td>
                  <td className={ui.cx(ui.td, "tabular-nums text-right font-bold")}>{s.priceFormatted}</td>
                  <td className={ui.td}>
                    <span className={`text-xs font-bold ${s.daysRemaining <= 3 ? "text-signal" : s.daysRemaining <= 7 ? "text-amber-500" : "text-verified"}`}>
                      {s.daysRemaining >= 999 ? "∞" : `${s.daysRemaining}d`}
                    </span>
                  </td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{s.endsAt ? fmtDate(s.endsAt) : "No expiry"}</td>
                </tr>
              ))}
              {activeSlots.length === 0 && (
                <tr>
                  <td colSpan={7} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                    No active placement slots.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Section 3: Maker Revenue Connections ── */}
      <div className={ui.cardList}>
        <div className="px-4 py-3 border-b border-hairline text-[11px] uppercase tracking-wider text-ink-dim font-bold">
          Maker Revenue Connections ({revenueConnections.length})
        </div>
        <div className="overflow-x-auto">
          <table className={ui.cx(ui.table, "min-w-[900px]")}>
            <thead>
              <tr>
                <th className={ui.th}>Maker</th>
                <th className={ui.th}>Product</th>
                <th className={ui.th}>Provider</th>
                <th className={ui.cx(ui.th, "text-right")}>MRR</th>
                <th className={ui.cx(ui.th, "text-right")}>ARR</th>
                <th className={ui.cx(ui.th, "text-right")}>Total Revenue</th>
                <th className={ui.th}>Verified</th>
                <th className={ui.th}>Last Sync</th>
              </tr>
            </thead>
            <tbody>
              {revenueConnections.map((r) => (
                <tr key={r.id} className={ui.tr}>
                  <td className={ui.td}>
                    <div className="font-bold">{r.userName}</div>
                    <div className="text-[10px] text-ink-dim">{r.userEmail}</div>
                  </td>
                  <td className={ui.td}>
                    {r.productSlug ? (
                      <Link href={`/product/${r.productSlug}`} className="font-bold hover:text-signal transition-colors">
                        {r.productName || "—"}
                      </Link>
                    ) : (
                      <span className="text-ink-dim">—</span>
                    )}
                  </td>
                  <td className={ui.cx(ui.td, "text-xs font-bold uppercase")}>{r.provider}</td>
                  <td className={ui.cx(ui.td, "tabular-nums text-right font-bold")}>{fmtCents(r.mrrCents)}</td>
                  <td className={ui.cx(ui.td, "tabular-nums text-right text-ink-dim")}>{fmtCents(r.arrCents)}</td>
                  <td className={ui.cx(ui.td, "tabular-nums text-right text-ink-dim")}>{fmtCents(r.totalRevenueCents)}</td>
                  <td className={ui.td}>
                    {r.isVerified ? (
                      <span className="text-xs font-bold text-verified uppercase">✓ Verified</span>
                    ) : (
                      <span className="text-xs text-ink-dim uppercase">Unverified</span>
                    )}
                  </td>
                  <td className={ui.cx(ui.td, "text-xs text-ink-dim")}>{r.syncedAt ? fmtDate(r.syncedAt) : "—"}</td>
                </tr>
              ))}
              {revenueConnections.length === 0 && (
                <tr>
                  <td colSpan={8} className={ui.cx(ui.td, "text-center text-ink-dim text-sm")}>
                    No maker revenue connections yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── SeedDataTab ─────────────────────────── */

function SeedDataTab() {
  const [status, setStatus] = useState<DatabaseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshStatus = async () => {
    try {
      setLoading(true);
      const res = await getDatabaseStatus();
      setStatus(res);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load database status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const handleToggleSection = async (sectionId: string, delist: boolean) => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await toggleSectionDelist(sectionId, delist);
      if (res.success) {
        setResultMsg(res.message);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update section delisting");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelistAllSections = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await delistAllSections();
      if (res.success) {
        setResultMsg(res.message);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to delist all sections");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestoreAllSections = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await restoreAllSections();
      if (res.success) {
        setResultMsg(res.message);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to restore all sections");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnpublishFromFeeds = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await unpublishAllProductsFromFeeds();
      if (res.success) {
        setResultMsg(res.message);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to delist products from feeds");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePublishToFeeds = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await publishAllArchivedProductsToFeeds();
      if (res.success) {
        setResultMsg(res.message);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to restore products to feeds");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePurge = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg(null);
      setResultMsg(null);
      const res = await purgeAllSeedData();
      if (res.success) {
        setResultMsg(res.message);
        setConfirmPurge(false);
        await refreshStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to purge seed data");
    } finally {
      setIsProcessing(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="w-full min-h-[50vh] flex items-center justify-center p-12">
        <LaunchFeedLoader size={36} label="Inspecting database state & records..." />
      </div>
    );
  }

  const liveCount = status?.liveProductsCount ?? 0;
  const archivedCount = status?.archivedProductsCount ?? 0;
  const totalCount = status?.productsCount ?? 0;
  const delistedSections = status?.delistedSections ?? [];

  return (
    <div className="space-y-6 text-ink">
      {/* Overview Status Cards */}
      <div className="rounded-xl border border-hairline bg-card shadow-card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-hairline pb-4">
          <div>
            <h3 className="text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
              <span>Database State &amp; Section Visibility Controller</span>
            </h3>
            <p className="text-xs text-ink-dim mt-0.5 font-sans">
              Delist and isolate products section-by-section (Daily, Weekly, Monthly, Yearly, All-Time, Categories, Featured) with zero database loss.
            </p>
          </div>
          <button
            onClick={refreshStatus}
            disabled={loading || isProcessing}
            className={ui.cx(ui.btn, ui.secondary)}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
              <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
              <path d="M3 21v-5h5" />
            </svg>
            <span>{loading ? "Refreshing..." : "Refresh Counts"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">Total In DB</div>
            <div className="text-xl font-bold font-sans text-ink mt-1">
              {loading ? "..." : totalCount}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-signal">Live on Feeds</div>
            <div className="text-xl font-bold font-sans text-signal mt-1">
              {loading ? "..." : liveCount}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">Delisted / Stored</div>
            <div className="text-xl font-bold font-sans text-ink-dim mt-1">
              {loading ? "..." : archivedCount}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">Submissions</div>
            <div className="text-xl font-bold font-sans text-ink mt-1">
              {loading ? "..." : (status?.submissionsCount ?? 0)}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">User Profiles</div>
            <div className="text-xl font-bold font-sans text-ink mt-1">
              {loading ? "..." : (status?.usersCount ?? 0)}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">Votes Cast</div>
            <div className="text-xl font-bold font-sans text-ink mt-1">
              {loading ? "..." : (status?.votesCount ?? 0)}
            </div>
          </div>
          <div className="rounded-lg border border-hairline bg-surface/60 p-3">
            <div className="text-[10px] uppercase font-bold text-ink-faint">Categories</div>
            <div className="text-xl font-bold font-sans text-ink mt-1">
              {loading ? "..." : (status?.categoriesCount ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification */}
      {resultMsg && (
        <div className="rounded-xl border border-signal/40 bg-signal/10 p-4 text-xs text-signal flex items-start justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs uppercase px-1.5 py-0.5 border border-signal/40 bg-void">OK</span>
            <span>{resultMsg}</span>
          </div>
          <button
            onClick={() => setResultMsg(null)}
            className="text-signal hover:underline cursor-pointer text-xs uppercase font-bold"
          >
            [ dismiss ]
          </button>
        </div>
      )}

      {/* Error Notification */}
      {errorMsg && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-400 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs uppercase px-1.5 py-0.5 border border-red-500/40 bg-void">ERROR</span>
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-red-400 hover:underline cursor-pointer text-xs uppercase font-bold"
          >
            [ dismiss ]
          </button>
        </div>
      )}

      {/* SECTION-WISE DELISTING SUITE */}
      <div className="rounded-xl border border-hairline bg-card shadow-card p-5 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-hairline pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-ink uppercase tracking-wider">
                Section-Wise Delisting Controls
              </h4>
              <span className={ui.pill()}>
                DATABASE SAFE · ZERO LOSS
              </span>
            </div>
            <p className="text-xs text-ink-dim mt-1 font-sans">
              Choose exactly which leaderboard or feed sections to clean up for real users without affecting the underlying database data.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDelistAllSections}
              disabled={isProcessing}
              className={ui.cx(ui.btn, ui.danger)}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
              </svg>
              <span>Delist All 7 Sections</span>
            </button>
            <button
              onClick={handleRestoreAllSections}
              disabled={isProcessing}
              className={ui.cx(ui.btn, ui.secondary)}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <span>Restore All Sections</span>
            </button>
          </div>
        </div>

        {/* Section List Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ALL_SECTIONS.map((sec) => {
            const isDelisted = delistedSections.includes(sec.id) || delistedSections.includes("all");
            return (
              <div
                key={sec.id}
                className={`p-4 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                  isDelisted
                    ? "border-red-500/30 bg-red-950/10"
                    : "border-hairline bg-surface/40 hover:bg-surface/70"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm text-ink flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isDelisted ? "bg-red-400" : "bg-signal"
                        }`}
                      />
                      <span>{sec.name}</span>
                    </div>
                    <span
                      className={ui.pill(isDelisted ? "bad" : "good")}
                    >
                      {isDelisted ? "DELISTED / HIDDEN" : "VISIBLE ON FEED"}
                    </span>
                  </div>
                  <p className="text-xs text-ink-dim mt-1.5 font-sans leading-relaxed">
                    {sec.desc}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-hairline pt-2.5">
                  <span className="text-[11px] text-ink-faint">
                    Target ID: <code className="text-ink">{sec.id}</code>
                  </span>

                  {isDelisted ? (
                    <button
                      onClick={() => handleToggleSection(sec.id, false)}
                      disabled={isProcessing}
                      className={ui.cx(ui.btnSm, ui.primary)}
                    >
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      <span>Restore to {sec.name}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleToggleSection(sec.id, true)}
                      disabled={isProcessing}
                      className={ui.cx(ui.btnSm, ui.danger)}
                    >
                      <svg className="w-3 h-3 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                      <span>Delist from {sec.name}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dual Operational Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Operation 1: Database Status Switch (Archive / Unarchive Products) */}
        <div className="rounded-xl border border-hairline bg-card shadow-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-hairline pb-2.5">
              <h4 className="text-xs sm:text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                <span>Database Product Status Mode</span>
              </h4>
              <span className={ui.pill()}>
                DATABASE SAFE · ZERO LOSS
              </span>
            </div>
            <p className="text-xs text-ink-dim leading-relaxed font-sans">
              Switches product status between <code className="text-signal font-bold">LIVE</code> and <code className="text-ink font-bold">ARCHIVED</code> directly in the database.
            </p>
            <p className="text-[11px] text-ink-faint font-sans">
              All 360° architecture specs, founder stories, comments, and votes remain safely preserved in the database.
            </p>
          </div>

          <div className="pt-3 border-t border-hairline space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              {liveCount > 0 && (
                <button
                  onClick={handleUnpublishFromFeeds}
                  disabled={isProcessing}
                  className={ui.cx(ui.btn, ui.secondary)}
                >
                  <svg className="w-3.5 h-3.5 text-signal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                  <span>Archive All Products in DB</span>
                </button>
              )}

              {archivedCount > 0 && (
                <button
                  onClick={handlePublishToFeeds}
                  disabled={isProcessing}
                  className={ui.cx(ui.btn, ui.primary)}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>Restore Products to LIVE</span>
                </button>
              )}
            </div>

            <div className="text-[10px] text-ink-dim">
              Status: <strong className="text-ink">{liveCount}</strong> live · <strong className="text-ink">{archivedCount}</strong> archived in DB
            </div>
          </div>
        </div>

        {/* Operation 2: Clean Slate Permanent Database Purge (Hard Wipe) */}
        <div className="rounded-xl border border-hairline bg-card shadow-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-hairline pb-2.5">
              <h4 className="text-xs sm:text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                <span>Permanent Database Purge</span>
              </h4>
              <span className={ui.pill("bad")}>
                HARD DATABASE WIPE
              </span>
            </div>
            <p className="text-xs text-ink-dim leading-relaxed font-sans">
              Permanently wipes seed and demo product records, mock votes, demo comments, and test founders from the PostgreSQL database.
            </p>
            <p className="text-[11px] text-ink-faint font-sans">
              <strong>Admin Safety Protection:</strong> Your admin credentials, app settings, categories, and genuine authenticated user accounts are automatically preserved.
            </p>
          </div>

          <div className="pt-3 border-t border-hairline space-y-3">
            {!confirmPurge ? (
              <div className="flex items-center justify-between flex-wrap gap-3">
                <button
                  onClick={() => setConfirmPurge(true)}
                  disabled={isProcessing}
                  className={ui.cx(ui.btn, ui.danger)}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                  <span>Purge All Seed Data from Database</span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border space-y-3 p-3.5 bg-red-950/20 border-red-500/30">
                <div className="text-xs font-bold text-red-400 flex items-center gap-1.5 uppercase">
                  <span>Confirm Complete Database Purge:</span>
                </div>
                <p className="text-xs text-ink-dim leading-relaxed font-sans">
                  This will permanently delete all {totalCount} product records and {status?.votesCount ?? 0} votes from the PostgreSQL database.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    onClick={handlePurge}
                    disabled={isProcessing}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
                  >
                    <span>{isProcessing ? "Purging..." : "Yes, Wipe All Seed Data Now"}</span>
                  </button>
                  <button
                    onClick={() => setConfirmPurge(false)}
                    disabled={isProcessing}
                    className={ui.cx(ui.btn, ui.secondary)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
