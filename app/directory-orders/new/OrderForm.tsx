"use client";

import { useEffect, useState } from "react";
import { input, textarea, cardPad } from "@/app/admin/ui";
import { listingLabels } from "@/lib/directory-orders/shared";
import { orderInput, type Listing } from "@/lib/directory-orders/validation";

type Props = {
  quantity: number; price: number; days: number; submissionId?: string;
  name: string; websiteUrl: string; brief: string; listing: Listing;
};

type Media = File | string;

// Keep the multipart request below the deployment's single-request limit.
async function prepare(file: File, logo: boolean) {
  if (file.size > 10_000_000 || !/^image\/(png|jpeg|webp|avif)$/.test(file.type)) throw new Error("Use a PNG, JPEG, WebP or AVIF up to 10 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    for (const limit of logo ? [800, 500, 320] : [1920, 1500, 1100]) {
      const ratio = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext("2d")!;
      if (!logo) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, logo ? "image/png" : "image/jpeg", .89));
      if (blob && blob.size < 680000) return new File([blob], logo ? "logo.png" : "screen.jpg", { type: blob.type });
    }
  } finally { bitmap.close(); }
  throw new Error("Please choose a smaller image.");
}

function Preview({ media, label, remove }: { media: Media; label: string; remove: () => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (typeof media === "string") { setSrc(media); return; }
    const url = URL.createObjectURL(media);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [media]);
  return <figure className="rounded-lg bg-surface p-2 min-w-0">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {src && <img src={src} referrerPolicy="no-referrer" alt={label} className="w-full object-contain h-24" />}
    <button type="button" className="w-full mt-1 text-xs hover:text-signal cursor-pointer" aria-label={"Remove " + label} onClick={remove}>Remove ×</button>
  </figure>;
}

function Section({ number, title, children }: { number: string; title: string; children: React.ReactNode }) {
  return <section className={cardPad + " space-y-4"}>
    <h2 className="text-lg font-semibold tracking-tight flex items-center gap-3">
      <span className="font-display text-signal text-xl font-black">{number}</span>{title}
    </h2>
    {children}
  </section>;
}

export default function OrderForm(props: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [logo, setLogo] = useState<Media | undefined>(props.listing.logoUrl);
  const [shots, setShots] = useState<Media[]>(props.listing.screenshots ?? []);
  const style = input + " block mt-1.5 w-full !h-11 !text-sm !font-normal";
  function field(name: keyof typeof listingLabels, hint: string, max = 2048, rows = 0, required = false) {
    const attrs = { name, required, defaultValue: props.listing[name], maxLength: max, placeholder: hint };
    return <label className="block font-medium min-w-0">{listingLabels[name]}{required && " *"}
      {rows ? <textarea className={textarea + " block w-full mt-1.5 !font-normal"} rows={rows} {...attrs} />
        : <input className={style} type={name.endsWith("Url") ? "url" : name === "contact" ? "email" : "text"} {...attrs} />}
    </label>;
  }
  const upload = (isLogo: boolean) => <label className="flex items-center justify-center w-full min-h-24 border border-dashed border-ink-faint/60 hover:border-signal hover:text-signal focus-within:ring-2 ring-signal rounded-xl cursor-pointer bg-surface/50 text-center text-sm p-3">
    <input className="sr-only" type="file" aria-label={isLogo ? "Upload logo" : "Upload screenshots"} accept="image/png,image/jpeg,image/webp,image/avif"
      multiple={!isLogo} disabled={busy} onChange={async e => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!files.length) return;
        setBusy(true); setError("");
        try {
          if (isLogo) setLogo(await prepare(files[0], true));
          else {
            if (shots.length + files.length > 5) throw new Error("Choose at most five screenshots.");
            const added: File[] = [];
            for (const file of files) added.push(await prepare(file, false));
            setShots(previous => previous.concat(added));
          }
        } catch (err) { setError(err instanceof Error ? err.message : "Could not read this image."); }
        finally { setBusy(false); }
      }} />
    {isLogo ? "+ Add logo" : "+ Add screenshots"}
  </label>;
  return <form className="grid lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-start mb-6 text-sm" onSubmit={async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    const form = new FormData(e.currentTarget);
    const order = {
      quantity: props.quantity, submissionId: props.submissionId, authorized: form.has("authorized"),
      name: form.get("name"), websiteUrl: form.get("websiteUrl"), brief: form.get("brief"), assetUrl: form.get("assetUrl") || undefined,
      listing: {
        ...Object.fromEntries(Object.keys(listingLabels).filter(k => String(form.get(k) || "").trim()).map(k => [k, form.get(k)])),
        logoUrl: typeof logo === "string" ? logo : undefined, screenshots: shots.filter(s => typeof s === "string"),
      },
    };
    try {
      const checked = orderInput.safeParse(order);
      if (!checked.success) {
        const key = checked.error.issues[0].path.at(-1) as keyof typeof listingLabels;
        throw new Error("Check the " + (listingLabels[key] || key) + " field.");
      }
      const body = new FormData();
      body.set("order", JSON.stringify(checked.data));
      if (logo instanceof File) body.set("logo", logo);
      for (const shot of shots) if (shot instanceof File) body.append("screenshots", shot);
      const res = await fetch("/api/directory-orders", { method: "POST", body });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) throw new Error(data.error || "Checkout unavailable.");
      window.location.assign(data.checkoutUrl);
    } catch (err) { setError(err instanceof Error ? err.message : "Try again shortly."); setBusy(false); }
  }}>
    <div className="space-y-5 min-w-0">
      <Section number="01" title="Product details">
        <p className="text-ink-dim text-xs">Fields marked * are required.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <label>Product name *<input className={style} name="name" defaultValue={props.name} required maxLength={140} /></label>
          <label>Website *<input className={style} name="websiteUrl" type="url" placeholder="https://example.com" defaultValue={props.websiteUrl} required /></label>
        </div>
        {field("tagline", "What does your product do in one sentence?", 255, 0, true)}
        <label className="block">Listing description *
          <textarea className={textarea + " mt-1.5 w-full block"} name="brief" rows={5} required minLength={10} maxLength={5000}
            placeholder="Explain the problem you solve, how it works and what makes it different." defaultValue={props.brief} />
        </label>
        <div className="grid sm:grid-cols-2 gap-4">
          {field("category", "e.g. Productivity", 140, 0, true)}{field("keywords", "Calendar, scheduling, SaaS", 1000)}
        </div>
      </Section>
      <Section number="02" title="Logo, screenshots and demo">
        <p className="text-ink-dim text-xs leading-relaxed">Add a square logo and up to five screenshots. PNG, JPEG, WebP or AVIF, up to 10 MB each. Remove personal data from images first.</p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
          {logo ? <Preview label="logo" media={logo} remove={() => setLogo(undefined)} /> : upload(true)}
          <div className={shots.length ? "grid grid-cols-2 gap-2" : ""}>
            {shots.map((s, i) => <Preview key={i} label={`screenshot ${i+1}`} media={s} remove={() => setShots(prev => prev.filter((_, n) => n !== i))} />)}
            {shots.length < 5 && upload(false)}
          </div>
        </div>
        {field("demoUrl", "Optional · Live demo, YouTube, Loom or Vimeo link")}
        <label className="block">Media kit URL<input className={style} name="assetUrl" type="url" placeholder="https://…" /></label>
      </Section>
      <Section number="03" title="Audience and pricing">
        {field("audience", "Who is this for?", 1000)}
        {field("features", "Add one feature per line", 3000, 4)}
        <div className="grid sm:grid-cols-2 gap-4">
          <label>Pricing model *<select className={style} name="pricing" required defaultValue="">
            <option value="">Choose a model</option>{["Free", "Freemium", "Free trial", "Subscription", "One-time", "Usage-based", "Contact sales", "Other"].map(v => <option key={v}>{v}</option>)}
          </select></label>
          {field("platforms", "Web, iOS, Android, macOS…", 250)}
        </div>
        {field("plans", "For example, free for individuals and $10/month per team", 2000)}
        {field("pricingUrl", "https://example.com/pricing")}
      </Section>
      <Section number="04" title="Public contact details">
        <p className="text-ink-dim text-xs">Only include information you’re comfortable sharing with directories.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {field("maker", "Public display name", 140)}{field("companyLocation", "City or country", 140)}
          {field("contact", "hello@example.com", 254)}{field("socialUrl", "https://…")}
        </div>
        {field("githubUrl", "https://github.com/…")}
      </Section>
      <Section number="05" title="For our team only">
        {field("exclusions", "Existing listings or directories to avoid", 2000, 2)}
        {field("notes", "Additional instructions. Never include passwords or API keys.", 2000, 3)}
      </Section>
    </div>
    <aside className={cardPad + " lg:sticky lg:top-32 space-y-5"}>
      <div>
        <p className="text-xs font-mono text-signal">Manual submissions</p>
        <h2 className="text-2xl font-semibold tracking-tight mt-1">{props.quantity} directories</h2>
        <p className="text-ink-dim mt-2 leading-relaxed">Submitted within {props.days} business days of confirmation, with live tracking and screenshot proof.</p>
      </div>
      <div className="border-y border-hairline py-4 space-y-2">
        <p className="flex justify-between">One-time price <span>${props.price}</span></p>
        <p className="flex justify-between text-verified">Admin discount <span>−${props.price}</span></p>
        <p className="flex justify-between font-semibold text-lg">Total <span>$0</span></p>
      </div>
      <label className="flex gap-2.5 items-start text-[13px] leading-relaxed"><input type="checkbox" name="authorized" required className="mt-1 accent-signal" />
        I authorize The Launch Feed to submit these product details and images to third-party directories on my behalf.
      </label>
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      <button disabled={busy} className="w-full rounded-full px-4 py-3 bg-signal text-on-signal font-semibold cursor-pointer disabled:opacity-60">
        {busy ? "Processing…" : "Start complimentary admin order →"}
      </button>
    </aside>
  </form>;
}
