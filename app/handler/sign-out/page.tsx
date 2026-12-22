"use client";

import { useEffect } from "react";
import { logoutSession } from "@/app/data";

export default function SignOutPage() {
  useEffect(() => {
    (async () => {
      await logoutSession().catch(() => {});
      window.location.href = "/";
    })();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center text-xs font-mono text-ink-dim">
      Signing out…
    </div>
  );
}
