"use client";

import { useState } from "react";
import { input, textarea, btn, primary, cardPad } from "@/app/admin/ui";

type Props = {
  admin: boolean; quantity: number; price: number; submissionId?: string;
  name: string; websiteUrl: string; brief: string; assetUrl: string;
};

export default function OrderForm(props: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className={cardPad + " text-sm space-y-4 mb-4"} onSubmit={async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      setError("");
      try {
        const res = await fetch("/api/directory-orders", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...Object.fromEntries(form), quantity: props.quantity, submissionId: props.submissionId,
            authorized: form.has("authorized"), assetUrl: form.get("assetUrl") || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.checkoutUrl) throw new Error(data.error || "Checkout unavailable.");
        window.location.assign(data.checkoutUrl);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Try again shortly.");
        setBusy(false);
      }
    }}>
      <label className="block">Product name
        <input className={input + " block mt-1 w-full"} name="name" defaultValue={props.name} required maxLength={140} />
      </label>
      <label className="block">Website
        <input className={input + " block mt-1 w-full"} name="websiteUrl" type="url" placeholder="https://example.com" defaultValue={props.websiteUrl} required />
      </label>
      <label className="block">Listing details
        <textarea className={textarea + " block mt-1 w-full"} name="brief" rows={6} required minLength={10} maxLength={5000}
          placeholder="Describe the product, its audience, key features, pricing and categories. Include any directories to avoid." defaultValue={props.brief} />
      </label>
      <label className="block">Logo or media kit URL (optional)
        <input className={input + " block mt-1 w-full"} type="url" name="assetUrl" defaultValue={props.assetUrl} />
      </label>
      <label className="flex gap-2 items-start"><input type="checkbox" name="authorized" required className="mt-1" />
        I authorize The Launch Feed to submit these product details to third-party directories on my behalf.
      </label>
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      <button disabled={busy} className={btn + " " + primary + " w-full !h-11 !text-sm"}>
        {busy ? "Creating order…" : props.admin ? "Start complimentary admin order · $0" : `Continue to test checkout · $${props.price} USD once`}
      </button>
    </form>
  );
}
