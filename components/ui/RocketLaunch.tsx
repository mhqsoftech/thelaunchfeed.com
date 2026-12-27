"use client";

import Link from "@/components/ui/SiteLink";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { siteUrl } from "@/lib/dashboard-urls";
import { getNext6AmIstRelease } from "@/lib/schedule";
import { useDashboard } from "@/lib/use-route-path";

/** Ignition and rumble before the rocket leaves the pad. */
const IGNITION_MS = 260;
/** Climb time to above the top of the screen. */
const FLIGHT_MS = 820;
/** Navigate mid-climb; /submit is prefetched, so the swap is instant. */
const NAVIGATE_AFTER_MS = 620;
/** The overlay outlives the navigation: smoke settles over /submit. */
const OVERLAY_MS = 2100;

const PATHS = {
  flame: "M12 16.6c1.1 1.5 1.6 2.8 1.6 3.7a1.6 1.6 0 0 1-3.2 0c0-.9.5-2.2 1.6-3.7z",
  fin: "M8 12.2 5.2 15v3.2l3-1.7zM16 12.2l2.8 2.8v3.2l-3-1.7z",
  body: "M12 1.8c2.7 2.1 4.1 5.3 4.1 9.1v4.8H7.9v-4.8c0-3.8 1.4-7 4.1-9.1z",
};

/** Launch vehicle used on the desktop pad: white body, signal nose and band. */
const VEHICLE_SVG = `<svg viewBox="0 0 16 50" class="tlf-lv" aria-hidden="true">
  <path class="tlf-lv-fin" d="M4 33 .6 40.5V45L4 42.2zM12 33l3.4 7.5V45L12 42.2z"/>
  <path class="tlf-lv-body" d="M8 .5c3.3 3.6 4 8.2 4 12.4V42.4H4V12.9C4 8.7 4.7 4.1 8 .5z"/>
  <path class="tlf-lv-nose" d="M8 .5c1.7 1.8 2.7 3.7 3.2 5.6H4.8C5.3 4.2 6.3 2.3 8 .5z"/>
  <rect class="tlf-lv-band" x="4" y="19" width="8" height="2.6"/>
  <rect class="tlf-lv-seam" x="4" y="30" width="8" height=".7"/>
  <path class="tlf-lv-nozzle" d="M5.4 42.4h5.2l1 4.6H4.4z"/>
</svg>`;

/** A minimal rocket, nose up. The flame only shows on hover and at lift-off. */
export function RocketIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`tlf-rk ${className}`} aria-hidden focusable="false">
      <path className="tlf-rk-flame" d={PATHS.flame} />
      <path className="tlf-rk-fin" d={PATHS.fin} />
      <path className="tlf-rk-body" d={PATHS.body} />
      <circle className="tlf-rk-window" cx="12" cy="9.2" r="1.7" />
    </svg>
  );
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function el(stage: HTMLElement, cls: string, css: string) {
  const node = document.createElement("span");
  node.className = cls;
  node.style.cssText = css;
  stage.appendChild(node);
  return node;
}

/** One billow of smoke that swells, drifts and thins out. */
function smoke(stage: HTMLElement, x: number, y: number, o: { dx: number; dy: number; size: number; scale: number; dur: number; delay?: number }) {
  const node = el(stage, "tlf-rk-smoke", `left:${x}px;top:${y}px;width:${o.size}px;height:${o.size}px;opacity:0`);
  node.animate(
    [
      { transform: "translate(-50%, -50%) scale(0.25)", opacity: 0 },
      { opacity: 0.95, offset: 0.12 },
      { opacity: 0.7, offset: 0.5 },
      { transform: `translate(calc(-50% + ${o.dx}px), calc(-50% + ${o.dy}px)) scale(${o.scale})`, opacity: 0 },
    ],
    { duration: o.dur, delay: o.delay ?? 0, easing: "cubic-bezier(0.15, 0.7, 0.3, 1)", fill: "both" },
  );
}

/**
 * Lift-off drawn straight onto <body>, outside React, so it keeps flying
 * while the router swaps the page underneath it: ignition glow, a ground
 * fog bank, the rocket rumbling then climbing on its plume, and a smoke
 * trail laid down behind it.
 */
function playLaunch(x: number, y: number, size: { w: number; h: number; vehicle?: boolean } = { w: 40, h: 40 }) {
  const stage = document.createElement("div");
  stage.className = "tlf-rk-stage";
  stage.setAttribute("aria-hidden", "true");
  document.body.appendChild(stage);
  const base = y + 18;

  // Ignition flash and shock ring at the pad.
  el(stage, "tlf-rk-glow", `left:${x}px;top:${base}px`).animate(
    [
      { transform: "translate(-50%, -50%) scale(0.2)", opacity: 0 },
      { transform: "translate(-50%, -50%) scale(1)", opacity: 1, offset: 0.25 },
      { transform: "translate(-50%, -50%) scale(1.6)", opacity: 0 },
    ],
    { duration: 700, easing: "ease-out", fill: "both" },
  );
  el(stage, "tlf-rk-ring", `left:${x}px;top:${y}px`).animate(
    [
      { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0.9 },
      { transform: "translate(-50%, -50%) scale(2.2)", opacity: 0 },
    ],
    { duration: 520, delay: IGNITION_MS - 60, easing: "ease-out", fill: "both" },
  );

  // Ground fog: a low bank that rolls out sideways, then billows on top.
  el(stage, "tlf-rk-fog", `left:${x}px;top:${base + 6}px`).animate(
    [
      { transform: "translate(-50%, -50%) scale(0.2, 0.4)", opacity: 0 },
      { opacity: 0.9, offset: 0.2 },
      { transform: "translate(-50%, -50%) scale(2.6, 1.3)", opacity: 0 },
    ],
    { duration: 1700, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)", fill: "both" },
  );
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    smoke(stage, x + rand(-10, 10), base + rand(-4, 8), {
      dx: side * rand(40, 190),
      dy: rand(-46, 6),
      size: rand(34, 64),
      scale: rand(2, 3.4),
      dur: rand(1200, 1800),
      delay: rand(0, IGNITION_MS + 120),
    });
  }

  // The rocket: rumble on the pad, then accelerate off the top.
  const flyer = el(stage, `tlf-rk-flyer${size.vehicle ? " tlf-rk-flyer-lv" : ""}`, `left:${x}px;top:${y}px;width:${size.w}px;height:${size.h}px`);
  flyer.innerHTML = size.vehicle
    ? `<span class="tlf-rk-plume"></span>${VEHICLE_SVG}`
    : `<span class="tlf-rk-plume"></span><svg viewBox="0 0 24 24" class="tlf-rk"><path class="tlf-rk-fin" d="${PATHS.fin}"/><path class="tlf-rk-body" d="${PATHS.body}"/><circle class="tlf-rk-window" cx="12" cy="9.2" r="1.7"/></svg>`;
  const plume = flyer.firstElementChild as HTMLElement;
  plume.animate([{ opacity: 0.2, height: "18px" }, { opacity: 1, height: "58px" }], { duration: IGNITION_MS, fill: "both", easing: "ease-in" });
  flyer.animate(
    [
      { transform: "translate(-50%, -50%)" },
      { transform: "translate(calc(-50% - 1.2px), calc(-50% + 1px))" },
      { transform: "translate(calc(-50% + 1.2px), calc(-50% - 1px))" },
      { transform: "translate(-50%, -50%)" },
    ],
    { duration: 55, iterations: Math.round(IGNITION_MS / 55) },
  );
  flyer.animate(
    [
      { transform: "translate(-50%, -50%)" },
      { transform: `translate(-50%, calc(-50% - ${y + 220}px))` },
    ],
    { duration: FLIGHT_MS, delay: IGNITION_MS, easing: "cubic-bezier(0.55, 0, 0.9, 0.35)", fill: "forwards" },
  );

  // Smoke trail: sample the rocket's position and leave billows behind it.
  const started = performance.now();
  const trail = window.setInterval(() => {
    const t = performance.now() - started;
    const r = flyer.getBoundingClientRect();
    if (t > IGNITION_MS + FLIGHT_MS || r.bottom < -40) return window.clearInterval(trail);
    if (t < IGNITION_MS) return;
    smoke(stage, r.left + r.width / 2 + rand(-3, 3), r.bottom + 14, {
      dx: rand(-26, 26),
      dy: rand(10, 36),
      size: rand(22, 36),
      scale: rand(2, 3),
      dur: rand(900, 1300),
    });
  }, 28);

  window.setTimeout(() => {
    window.clearInterval(trail);
    stage.remove();
  }, OVERLAY_MS);
}

/**
 * A link to /submit that plays a short rocket launch, then navigates.
 * Modified clicks (new tab, etc.) and reduced-motion users get a plain link.
 */
export function RocketLaunchLink({
  className = "",
  label = "Launch your product",
  children,
}: {
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLAnchorElement>(null);
  const [launching, setLaunching] = useState(false);

  // Dashboards sit on their own domain, so leaving one is a page load.
  const target = useDashboard() ? siteUrl("/submit") : "/submit";
  const external = target !== "/submit";

  useEffect(() => {
    if (!external) router.prefetch(target);
  }, [router, target, external]);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    if (launching) return;
    // Lift off from the rocket itself when the link draws one (the pad).
    const rocket = ref.current?.querySelector<HTMLElement>("[data-rocket]");
    const r = (rocket ?? ref.current)?.getBoundingClientRect();
    if (r)
      playLaunch(r.left + r.width / 2, r.top + r.height / 2, {
        w: rocket ? r.width : 40,
        h: rocket ? r.height : 40,
        vehicle: rocket?.dataset.rocket === "vehicle",
      });
    setLaunching(true);
    window.setTimeout(() => (external ? window.location.assign(target) : router.push(target)), r ? NAVIGATE_AFTER_MS : 0);
    // Re-arm if we stay on the page (e.g. already on /submit).
    window.setTimeout(() => setLaunching(false), OVERLAY_MS);
  };

  return (
    <Link
      ref={ref}
      href="/submit"
      aria-label={label}
      onClick={onClick}
      data-launching={launching ? "" : undefined}
      className={className}
    >
      {children}
    </Link>
  );
}

/** "T−hh:mm:ss" to the next 6:00 AM IST batch; null until mounted (no SSR mismatch). */
function useTMinus() {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => {
      const ms = Math.max(0, getNext6AmIstRelease(new Date()).getTime() - Date.now());
      const t = Math.floor(ms / 1000);
      const pad = (n: number) => String(n).padStart(2, "0");
      setLabel(`T\u2212${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return label;
}

/**
 * Desktop: a small launch complex at the bottom centre. A launch vehicle on
 * its mobile launcher, a gantry with crew-access arm and beacon, a lightning
 * mast and a flame trench, venting vapour, with a live T-minus to the next
 * batch. Clicking swings the arm away and launches the vehicle.
 */
export function RocketLauncherFab() {
  const tMinus = useTMinus();
  return (
    <RocketLaunchLink className="tlf-pad">
      <span className="tlf-pad-scene" aria-hidden>
        <svg viewBox="0 0 84 76" className="tlf-pad-art" focusable="false">
          {/* ground and flame trench */}
          <rect className="tlf-pad-ground" x="0" y="64" width="84" height="12" />
          <path className="tlf-pad-trench" d="M40 64h12l-2 6H42z" />
          <path className="tlf-pad-deck" d="M2 64h80" />
          {/* lightning mast with its guy wire */}
          <path className="tlf-pad-mast" d="M75 14v50M75 14 62 64" />
          {/* gantry: two rails with cross bracing, a cap and a beacon */}
          <g className="tlf-pad-tower">
            <path d="M12 12V64M21 12V64" />
            <path d="M12 12 21 19 12 26 21 33 12 40 21 47 12 54 21 61" />
            <path d="M10 12h13" />
            <path d="M16.5 6v6" />
          </g>
          <circle cx="16.5" cy="5" r="1.7" className="tlf-pad-beacon" />
          {/* crew-access arm, swings away at launch */}
          <path className="tlf-pad-arm" d="M21 22h15.5" />
          {/* mobile launcher the vehicle stands on */}
          <path className="tlf-pad-launcher" d="M31 58h22v6H31z" />
          <path className="tlf-pad-launcher-legs" d="M33 58v-3M51 58v-3" />
        </svg>
        <span className="tlf-pad-vent tlf-pad-vent-l" />
        <span className="tlf-pad-vent tlf-pad-vent-r" />
        <span className="tlf-pad-glow" />
        <span data-rocket="vehicle" className="tlf-pad-rocket tlf-rk-icon" dangerouslySetInnerHTML={{ __html: VEHICLE_SVG }} />
      </span>
      <span className="tlf-pad-copy">
        <span className="tlf-pad-title">Launch</span>
        <span className="tlf-pad-tminus">{tMinus ?? "Next batch"}</span>
      </span>
      <span className="tlf-rocket-tip" aria-hidden>
        Launch your product
      </span>
    </RocketLaunchLink>
  );
}
