"use client";

import { useEffect, useState } from "react";
import type { Order } from "@/lib/directory-orders/queries";
import { defaultMail, fillTemplate, listingLabels, pausedMessage, type DirectorySettings, type MailTemplate } from "@/lib/directory-orders/shared";
import { btn, cardPad, input, primary, secondary, textarea } from "@/app/admin/ui";

const api = "/api/directory-orders";
const settingsUrl = api + "/availability";

export function useSettings() {
  const [settings, set] = useState<DirectorySettings>();
  const [error, setError] = useState("");
  const [busy, loading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(settingsUrl, { signal: controller.signal }).then(async res => {
      if (!res.ok) throw new Error();
      set(await res.json());
    }).catch(() => { if (!controller.signal.aborted) setError("Could not load order settings. Refresh to retry."); });
    return () => controller.abort();
  }, []);
  async function save(value: Partial<DirectorySettings> | { cmsInviteEmail: null }) {
    setError(""); loading(true);
    try {
      const res = await fetch(settingsUrl, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(value) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not save changes.");
      set(result);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save changes."); return false; }
    finally { loading(false); }
  }
  return { settings, save, busy, error };
}

function Editor({ initial, order, submit }: { initial: MailTemplate; order?: Order; submit: (draft: MailTemplate) => Promise<boolean> }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = fillTemplate(draft, { product: order?.name || "Daybook", name: order ? order.owner.name || order.owner.username : "Sam", quantity: order?.quantity || 50 });
  return <form className="space-y-3 mt-4" onChange={() => setSaved(false)} onSubmit={async e => {
    e.preventDefault();
    setBusy(true);
    try { setSaved(await submit(draft)); } finally { setBusy(false); }
  }}>
    <p className="text-xs text-ink-dim">Use {"{{name}}, {{product}} and {{quantity}}"}. The order link and submission count are included automatically.</p>
    <label className="block">Subject<input required className={input + " block w-full mt-1"} maxLength={160} value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} /></label>
    <label className="block">Message<textarea required className={textarea + " block w-full mt-1"} rows={6} maxLength={4000} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} /></label>
    <div className="rounded-xl bg-surface p-4 space-y-2 break-words">
      <p className="font-mono text-xs text-ink-dim">{order ? "To " + order.owner.email : "Example preview"}</p>
      <strong>{preview.subject}</strong><p className="whitespace-pre-wrap">{preview.body}</p>
      <span className="block text-signal font-medium">View submissions and proof →</span>
    </div>
    <div className="flex flex-wrap gap-2 items-center">
      <button disabled={busy} className={btn + " " + primary}>{order ? "Send completion email" : "Save template"}</button>
      {!order && <button className={btn + " " + secondary} type="button" onClick={() => { setDraft(defaultMail); setSaved(false); }}>Restore default text</button>}
      {saved && <span role="status" className="text-verified">{order ? "Queued" : "Template saved"}</span>}
    </div>
  </form>;
}

function CmsRecipient({ state }: { state: ReturnType<typeof useSettings> }) {
  const { settings, save, busy } = state;
  const [draft, setDraft] = useState<string>();
  const email = draft ?? settings?.cmsInviteEmail ?? "";
  const [saved, setSaved] = useState(false);
  if (!settings) return null;
  async function update(cmsInviteEmail: string | null) {
    setSaved(false);
    if (await save({ cmsInviteEmail })) { setDraft(undefined); setSaved(true); }
  }
  return <details className="pt-3 border-t border-hairline">
    <summary className="text-signal cursor-pointer font-medium text-[13px] break-all">
      CMS invite email · {settings.cmsInviteEmail || "Off"}
    </summary>
    <form className="mt-4 space-y-3" onSubmit={e => { e.preventDefault(); void update(email.trim()); }}>
      <label className="block text-sm font-medium">Footer-only invitation recipient
        <input type="email" autoComplete="off" required maxLength={254} placeholder="cms@example.com"
          className={input + " block mt-1.5 w-full max-w-md"} value={email} onChange={e => { setDraft(e.target.value); setSaved(false); }} />
      </label>
      <p className="text-xs leading-relaxed text-ink-dim">Use a mailbox you control. Customers who request footer help will see this address after payment. Changing it affects future requests for the address. Existing invitations must be revoked in the CMS.</p>
      <p className="text-xs text-ink-dim break-words">Source · {settings.cmsSource === "environment" ? "DIRECTORY_CMS_INVITE_EMAIL" : settings.cmsSource === "dashboard" ? "Dashboard override" : "Invitations disabled"}</p>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || !email.trim() || email.trim() === settings.cmsInviteEmail} className={btn + " " + primary}>Save address</button>
        <button type="button" disabled={busy || !settings.cmsInviteEmail} onClick={() => void update("")} className={btn + " " + secondary}>Disable invitations</button>
        <button type="button" disabled={busy || settings.cmsSource === "environment"} onClick={() => void update(null)} className={btn + " " + secondary}>Use environment setting</button>
      </div>
      {saved && <p className="text-xs text-verified" role="status">Invitation settings saved.</p>}
    </form>
  </details>;
}

export function Controls({ state }: { state: ReturnType<typeof useSettings> }) {
  const { settings, save, busy, error } = state;
  return <section className={cardPad + " space-y-4"}>
    {settings && <>
      <div className="grid md:grid-cols-2 gap-5">
        {[{ title: "New orders", active: !settings.paused, toggle: () => save({ paused: !settings.paused }),
          message: settings.paused ? pausedMessage : "Accepting new submissions." },
          { title: "Completion email", active: settings.automatic, toggle: () => save({ automatic: !settings.automatic }),
            message: settings.automatic ? "Send after the final submission." : "Manual sends only." },
        ].map(({ title, active, toggle, message }) => (
          <div key={title} className="flex items-center justify-between gap-3">
            <div><h3 className="font-semibold">{title}</h3><p className="text-xs mt-1 text-ink-dim">{message}</p></div>
            <button type="button" role="switch" aria-label={title} aria-checked={active} disabled={busy} onClick={toggle}
              className={`shrink-0 h-6 w-11 p-1 rounded-full cursor-pointer transition-colors ${active ? "bg-signal" : "bg-ink-faint"}`}>
              <span className={`block size-4 rounded-full bg-white transition-transform ${active ? "translate-x-5" : ""}`} />
            </button>
          </div>
        ))}
      </div>
      <CmsRecipient state={state} />
      <details className="pt-3 border-t border-hairline">
        <summary className="text-signal cursor-pointer font-medium text-[13px]">Edit completion email template</summary>
        <Editor initial={settings.template} submit={template => save({ template })} />
      </details>
    </>}
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {!settings && !error && <p>Loading order settings…</p>}
  </section>;
}

export function Completion({ order, refresh }: { order: Order; refresh: () => void }) {
  const { settings, error } = useSettings();
  const [issue, showIssue] = useState("");
  const status = order.mail?.status;
  const available = !status || status === "FAILED" || status === "SKIPPED";
  return <section className={cardPad}>
    <h3 className="font-semibold mb-2">Completion email</h3>
    <p className="text-ink-dim">{status || "Not sent"} · {order.owner.email}{order.mail?.sentAt && " · " + new Date(order.mail.sentAt).toLocaleString()}</p>
    {order.quantity === 110 && <p className="text-xs text-ink-dim mt-2">Automatic and manual emails include a CSV with all 110 submission records and private proof links.</p>}
    {available && settings && <details className="mt-2">
      <summary className="cursor-pointer text-signal">Review and send manually</summary>
      <Editor initial={settings.template} order={order} submit={async draft => {
        try {
          const res = await fetch(api + "/" + order.id + "/completion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
          if (!res.ok) throw new Error((await res.json()).error);
          showIssue(""); refresh(); return true;
        } catch (e) { showIssue(e instanceof Error ? e.message : "Could not queue email."); return false; }
      }} />
    </details>}
    {(error || issue) && <p role="alert" className="text-rose-600">{issue || error}</p>}
  </section>;
}

export function Brief({ order }: { order: Order }) {
  const listing = order.listing;
  const files = [
    ...order.assets.map(asset => ({ url: api + "/assets/" + asset.id, label: asset.position ? "Screenshot" : "Logo", local: true })),
    ...(listing?.logoUrl ? [{ url: listing.logoUrl, label: "Logo", local: false }] : []),
    ...(listing?.screenshots ?? []).map(url => ({ url, label: "Screenshot", local: false })),
  ];
  return <details className={cardPad}>
    <summary className="cursor-pointer font-semibold">Product brief and assets <span className="font-normal text-ink-dim">· {files.length} images</span></summary>
    <div className="space-y-4 mt-4 [overflow-wrap:anywhere]">
      <p className="whitespace-pre-wrap">{order.brief}</p>
      <dl className="grid gap-3">
        {(Object.keys(listingLabels) as (keyof typeof listingLabels)[]).map(key => {
          const value = listing?.[key];
          return value && <div key={key} className="sm:grid sm:grid-cols-[160px_minmax(0,1fr)] gap-2">
            <dt className="text-ink-dim">{listingLabels[key]}</dt>
            <dd className="whitespace-pre-wrap">{key.endsWith("Url") ? <a href={value} target="_blank" rel="noreferrer" className="text-signal">{value} ↗</a> : value}</dd>
          </div>;
        })}
      </dl>
      {order.assetUrl && <a className="text-signal" target="_blank" rel="noreferrer" href={order.assetUrl}>Media kit ↗</a>}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {files.map(({ url, label, local }, i) => <figure key={i} className="p-2 rounded-xl border border-hairline">
          <a className="block text-xs text-ink-dim" href={url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} referrerPolicy="no-referrer" alt={label} loading="lazy" className="w-full h-28 object-contain mb-2" />{label} ↗
          </a>
          {local && <a className="text-xs text-signal font-medium" href={url} download>Download</a>}
        </figure>)}
      </div>
      <p className="text-xs text-ink-dim">Order account · {order.owner.name} · {order.owner.email}</p>
    </div>
  </details>;
}

export function FooterAccess({ order, complete, edit }: { order: Order; complete: boolean; edit: boolean }) {
  const [address, setAddress] = useState<string | null>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = order.listing?.footerHelp;
  if (!request || order.status !== "PAID") return null;
  async function check() {
    setBusy(true);
    setError(false);
    setAddress(undefined);
    try {
      const res = await fetch(api + "/" + encodeURIComponent(order.id) + "/cms-invite", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setAddress((await res.json()).email);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section className={cardPad + " space-y-2"}>
    <h3 className="font-semibold">Optional footer badge · {request.platform}</h3>
    {order.test ? <p>Test order. Please do not grant site access.</p> : complete ?
      <p>Remove any remaining access in your CMS.</p> : <>
        <p className="text-ink-dim">{edit ? "The customer requested help. Confirm their choice of badge before editing the footer. This request does not confirm access."
          : "Approve the badge first. Then invite the address below through your CMS with permission to edit the footer only. Revoke access after the edit. If your CMS needs wider permissions, install the badge yourself."}</p>
        <button className={btn + " " + secondary} disabled={busy} onClick={check}>{busy ? "Checking…" : address ? "Refresh invite email" : "Show invite email"}</button>
        <div aria-live="polite" className="break-all font-medium">
          {address || (address === null ? (edit ? "Set an address under Directory orders → CMS invite email." : "Invitations are currently off. No access is needed for your submissions.") : null)}
          {error && "Could not check the invite address. Refresh the order before retrying."}
        </div>
        <p className="text-xs text-ink-dim">Never share your password, sign-in code or invitation link.</p>
      </>}
  </section>;
}
