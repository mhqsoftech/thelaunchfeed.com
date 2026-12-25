"use client";

import { useEffect, useState } from "react";
import { btn, pill, primary, secondary } from "@/app/admin/ui";

export function AssistantPanel() {
  const [version, setVersion] = useState("");
  const [help, showHelp] = useState(false);
  function probe() {
    setVersion("");
    document.dispatchEvent(new Event("tlf-assistant-probe"));
  }
  useEffect(() => {
    const ready = (event: Event) => setVersion((event as CustomEvent<string>).detail);
    document.addEventListener("tlf-assistant-ready", ready);
    document.addEventListener("tlf-assistant-installed", probe);
    window.addEventListener("focus", probe);
    document.dispatchEvent(new Event("tlf-assistant-probe"));
    return () => {
      document.removeEventListener("tlf-assistant-ready", ready);
      document.removeEventListener("tlf-assistant-installed", probe);
      window.removeEventListener("focus", probe);
    };
  }, []);
  return <section aria-label="Directory Assistant" className="rounded-2xl bg-signal/5 p-4 sm:p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center flex-wrap gap-2">
          <h2 className="font-semibold">Directory Assistant</h2>
          <span role="status" className={pill(version ? "good" : "neutral")}>{version ? "Detected · v" + version : "Not detected"}</span>
        </div>
        <p className="mt-1 text-xs text-ink-dim">{version ? "Choose a directory in an open task to connect it." : "Fill forms and send screenshot proof back to this dashboard in Chrome."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btn + " " + secondary} aria-expanded={help} onClick={() => { probe(); showHelp(!help); }}>{help ? "Hide setup" : "Extension setup"}</button>
        <a className={btn + " " + (version ? secondary : primary)} download href="/api/directory-orders/extension">Download extension ↓</a>
      </div>
    </div>
    {help && <ol className="list-decimal pl-5 mt-4 space-y-2 text-[13px] leading-relaxed">
      <li>Extract the ZIP. Open <code>chrome://extensions</code>, enable Developer mode and choose <strong>Load unpacked</strong>. Select the folder containing manifest.json. Disable older copies.</li>
      <li>Pin Directory Assistant and open it on this dashboard to reconnect. Keep this tab open.</li>
      <li>Open an order, choose an eligible directory and connect the task. Open the form and use <strong>Fill empty fields</strong> in the popup. Review and submit manually.</li>
      <li>Capture the visible confirmation. Check the screenshot for private details here before saving.</li>
    </ol>}
  </section>;
}

export function TaskConnection({ url, enabled, onChange }: { url?: string; enabled: boolean; onChange: (enabled: boolean) => void }) {
  const [status, setStatus] = useState<"idle" | "waiting" | "missing">("idle");
  useEffect(() => {
    function disconnect() { onChange(false); }
    document.addEventListener("tlf-assistant-disconnected", disconnect);
    return () => document.removeEventListener("tlf-assistant-disconnected", disconnect);
  }, [onChange]);
  function activate(button: HTMLButtonElement) {
    setStatus("waiting");
    const connected = () => {
      clearTimeout(timer);
      if (!button.isConnected) return;
      setStatus("idle");
      onChange(true);
    };
    const timer = setTimeout(() => {
      button.removeEventListener("tlf-assistant-connected", connected);
      if (button.isConnected) setStatus("missing");
    }, 2500);
    button.addEventListener("tlf-assistant-connected", connected, { once: true });
    button.dispatchEvent(new Event("tlf-assistant-activate", { bubbles: true }));
  }
  return <div className="rounded-xl bg-card p-3 flex items-center justify-between gap-3 flex-wrap">
    <div className="flex-1 min-w-40">
      <strong>Directory Assistant</strong>
      <p role="status" className="text-xs mt-1 text-ink-dim">{!url ? "Select an eligible directory first." : enabled
        ? "Connected to this task. Open the form and use the Chrome popup."
        : status === "missing" ? "Open the Chrome extension on this dashboard, then retry. See Extension setup above for installation."
        : "Allow the extension to fill this form and return proof."}</p>
    </div>
    <button type="button" data-assistant-connect="" disabled={!url || status === "waiting"} className={btn + " " + (enabled || !url ? secondary : primary)}
      onClick={e => enabled ? onChange(false) : activate(e.currentTarget)}>
      {enabled ? "Disconnect" : status === "waiting" ? "Connecting…" : "Connect extension"}
    </button>
    {enabled && url && <a className={btn + " " + primary} href={url} target="_blank" rel="noreferrer">Open form ↗</a>}
  </div>;
}
