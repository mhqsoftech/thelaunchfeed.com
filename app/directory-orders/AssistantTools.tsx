"use client";

import { useEffect, useState } from "react";
import type { Order, Task } from "@/lib/directory-orders/queries";
import type { performance } from "@/lib/directory-orders/assistant";
import { btn, secondary, input, textarea, cardPad } from "@/app/admin/ui";

const api = "/api/directory-orders/";
const button = btn + " " + secondary;
export function DirectoryPerformance() {
  const [data, setData] = useState<ReturnType<typeof performance>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller=new AbortController();
    fetch(api+"performance",{signal:controller.signal}).then(async res=>{
      if(!res.ok) throw Error();
      setData(await res.json());
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[]);
  return <section className={cardPad+" space-y-4"}>
    <h2 className="font-semibold text-lg">Directory results</h2>
    <p className="text-sm text-ink-dim">Acceptance uses published and declined decisions only. Referral sessions are cumulative figures entered from customer analytics. A dash means no report. Test checkouts are excluded.</p>
    {!data ? <p>{failed?"Could not load results.":"Loading results…"}</p> : !data.length ? <p>No recorded submissions yet.</p> :
      <div className="overflow-x-auto"><table className="text-left w-full whitespace-nowrap text-sm">
        <thead><tr>{["Directory","Submitted","Pending","Published","Declined","Acceptance","Sessions","Reports"].map(k=><th key={k} className="px-3">{k}</th>)}</tr></thead>
        <tbody>{data.map(d=><tr key={d.domain}>{[d.domain,d.total,d.total-d.live-d.declined,d.live,d.declined,
          d.live+d.declined?Math.round(100*d.live/(d.live+d.declined))+"%":"—",d.measured?d.visits:"—",d.measured].map((v,i)=><td key={i} className="px-3 tabular-nums">{v}</td>)}</tr>)}</tbody>
      </table></div>}
  </section>;
}

export function RecordTraffic({task,order}:{task:Task; order:Order}) {
  const [message,setMessage]=useState("");
  const [count,setCount]=useState(String(order.traffic[task.id]??""));
  async function save() {
    if(!count.trim() || !Number.isInteger(Number(count)) || Number(count)<0) return setMessage("Enter a whole number.");
    setMessage("Saving…");
    const res=await fetch(api+"performance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({taskId:task.id,visits:Number(count)})}).catch(()=>null);
    setMessage(res?.ok?"Report saved.":"Could not save.");
  }
  return <div className="space-y-2">
    <label className="block">Cumulative referral sessions from {task.domain}
      <input type="text" inputMode="numeric" className={input+" ml-2 w-28"} value={count} onChange={e=>setCount(e.target.value)} />
    </label>
    <button type="button" className={button} onClick={save}>Update report</button> <span role="status">{message}</span>
  </div>;
}

export function AssistantTools({task,order,domain,selectDescription}:{
  task:Task;order:Order;domain:string;selectDescription:(text:string)=>void
}) {
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState("");
  const [drafts,setDrafts]=useState<string[]>([]);
  const [copy,setCopy]=useState("");
  const [payload,setPayload]=useState("");
  const [profile,setProfile]=useState("");
  const [confirm,setConfirm]=useState(false);
  const [copied,setCopied]=useState("");
  const variant=copy.trim();
  const params={orderId:order.id,taskId:task.id,domain,version:task.version};
  const campaign=new URL(order.websiteUrl);
  campaign.searchParams.set("utm_source",domain);
  campaign.searchParams.set("utm_medium","referral");
  campaign.searchParams.set("utm_campaign","directory");
  async function run(action:string){
    setLoading(true); setMessage(""); setPayload(""); setProfile("");
    try{
      const res=await fetch(api+"assistant",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...params,action,confirmed:confirm,variant})});
      const data=await res.json();
      if(!res.ok) throw Error(data.error);
      if(action==="variants") {
        setDrafts([data.summary,data.pitch,data.useCase]);
        setMessage("Choose a draft and check its claims. The original order stays unchanged.");
      } else if(data.duplicate) {
        setMessage("Existing listing or prior publish attempt detected. Verify directly before continuing.");
        if(data.url)setProfile(data.url);
      } else if(action==="check") {
        setPayload(JSON.stringify(data.body,null,2));
        setMessage(data.simulation?"Test order · preview only.":"No exact website match found. Verify name matches and review the public payload.");
      } else {
        setProfile(data.url);
        setMessage("Published. Open the profile, capture proof and confirm the task manually.");
      }
    } catch(err) { setMessage(err instanceof Error ? err.message : "Request failed."); }
    finally {setLoading(false);setConfirm(false);}
  }
  function edit(value:string) { setCopy(value); selectDescription(value.trim()); setPayload(""); setConfirm(false); }
  return <div className="space-y-3 rounded-xl bg-card p-4">
    <div className="flex gap-2 flex-wrap items-center">
      <a className={button} href={"https://www.google.com/search?q="+encodeURIComponent("site:"+domain+" "+campaign.hostname)} target="_blank" rel="noreferrer">Check existing listings ↗</a>
      <button type="button" className={button} disabled={loading} onClick={()=>run("variants")}>Write 3 descriptions</button>
      {domain==="listedstartups.com" && <button type="button" className={button} disabled={loading} onClick={()=>run("check")}>Check API & preview</button>}
    </div>
    <p role="status" className="text-xs text-signal">{loading?"Working…":message}</p>
    {drafts.map((draft,i)=><button type="button" className="block w-full rounded-lg p-3 bg-surface text-left hover:text-signal" key={i} disabled={loading} onClick={()=>edit(draft)}>
      <strong>{["Summary","Pitch","Use case"][i]} · {draft.length} characters</strong><span className="block mt-1">{draft}</span>
    </button>)}
    {drafts.length>0 && <label className="block">Description for this submission · {variant.length || "Original"}
      <textarea disabled={loading} className={textarea+" block w-full"} maxLength={1500} value={copy} placeholder="Choose a variant above or leave blank for the original." onChange={e=>edit(e.target.value)} />
    </label>}
    <div className="flex flex-wrap gap-2 items-center">
      {variant && <button type="button" className={button} onClick={()=>navigator.clipboard.writeText(variant).then(()=>setCopied("Description copied."),()=>setCopied("Select and copy the draft manually."))}>Copy variant</button>}
      <button type="button" className={button} title={campaign.href} onClick={()=>navigator.clipboard.writeText(campaign.href).then(()=>setCopied("Tagged URL copied."),()=>setCopied(campaign.href))}>Copy referral URL</button>
      <span className="text-xs break-all">{copied || "Use tracking parameters only where allowed."}</span>
    </div>
    {payload && <>
      <pre className="whitespace-pre-wrap break-all text-xs p-3 rounded-lg bg-surface">{payload}</pre>
      {!order.test && <>
        <label className="flex gap-2"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} />I checked for duplicates and authorize immediate public posting of this listing.</label>
        <button type="button" className={button} disabled={!confirm||loading} onClick={()=>run("publish")}>Publish to Listed Startups</button>
      </>}
    </>}
    {profile && <a href={profile} target="_blank" rel="noreferrer" className="text-signal underline">Check published listing ↗</a>}
  </div>;
}
