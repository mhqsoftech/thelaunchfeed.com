"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";

const Dashboard = createContext<string | null>(null);

/** Sits in the root layout, the only place that can see which route is showing. */
export function RoutePathProvider({ children }: { children: ReactNode }) {
  const [segment] = useSelectedLayoutSegments();
  const dashboard = segment === "admin" || segment === "profile" ? `/${segment}` : null;
  return <Dashboard.Provider value={dashboard}>{children}</Dashboard.Provider>;
}

/** "/admin" or "/profile" when that dashboard is showing, on its subdomain or not. */
export const useDashboard = () => useContext(Dashboard);

/**
 * The page being shown. The address bar reads "/" on the admin subdomain and
 * "/@name" on the user one, so those two go by their route instead.
 */
export function useRoutePath(): string {
  const path = usePathname() || "/";
  return useDashboard() ?? path;
}
