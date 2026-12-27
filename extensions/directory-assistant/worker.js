import { fillForm, watchConfirmation } from "./forms.mjs";

const session = chrome.storage.session;
const trusted = ["https://thelaunchfeed.com","https://www.thelaunchfeed.com","http://localhost:3000"];
function adminPage(raw) {
  const url = new URL(raw || "about:blank");
  return (url.origin === "https://admin.thelaunchfeed.com" && url.pathname === "/") ||
    (trusted.includes(url.origin) && url.pathname === "/admin");
}
async function context(tabId) {
  const { admin } = await session.get("admin");
  if (!admin) throw Error("Open the Launch Feed admin dashboard and enable this task.");
  const job = await chrome.tabs.sendMessage(admin,{type:"prepare"}).catch(()=>null);
  if (!job) throw Error("Enable the selected task in the admin dashboard. Check your admin session.");
  const tab = await chrome.tabs.get(tabId);
  const expected = new URL(job.url);
  const current = new URL(tab.url || "about:blank");
  if (expected.protocol !== "https:" || current.origin !== expected.origin || !tab.active ||
    expected.hostname.replace(/^www\./,"") !== job.domain) throw Error("Open the selected form on " + expected.hostname + ".");
  return { job, tab, admin, origin:expected.origin };
}

async function capture(tabId, key) {
  const {job,tab,admin,origin} = await context(tabId);
  if (job.key !== key) throw Error("Task changed. Start again.");
  const checkActive = async () => {
    const [current] = await chrome.tabs.query({active:true,windowId:tab.windowId});
    if (current?.id !== tabId || current.url !== tab.url || new URL(current.url).origin !== origin ||
        !(await chrome.windows.get(tab.windowId)).focused) throw Error("Keep the confirmation visible.");
  };
  await checkActive();
  const data = await chrome.tabs.captureVisibleTab(tab.windowId,{format:"jpeg",quality:86});
  await checkActive();
  const receipt = await chrome.tabs.sendMessage(admin,{type:"proof",data,key});
  if (!receipt?.attached) throw Error("Proof was not attached. Check for an existing screenshot or changed task.");
  await session.remove("watch");
  await chrome.action.setBadgeText({tabId,text:"OK"});
  return {message:"Proof preview sent. Redact private details and confirm in Admin."};
}

async function handle(msg,sender) {
  if (msg.type === "register" && sender.tab && sender.frameId===0) {
    const url = sender.tab.url || sender.url;
    if (adminPage(url) && new URL(sender.url).origin === new URL(url).origin) {
      const {admin} = await session.get("admin");
      if (admin !== undefined && admin !== sender.tab.id)
        await chrome.tabs.sendMessage(admin, {type:"disconnect"}).catch(()=>{});
      await session.remove("watch");
      await session.set({admin:sender.tab.id});
      return {registered:true};
    }
    return {};
  }
  if (msg.type === "confirmation" && sender.tab && sender.frameId===0) {
    const {watch} = await session.get("watch");
    if (!watch || watch.tabId!==sender.tab.id || watch.until!==msg.until ||
        watch.until<=Date.now() || sender.origin!==watch.origin) return {};
    return capture(watch.tabId,watch.key);
  }
  if (sender.url !== chrome.runtime.getURL("popup.html")) throw Error("Use the extension popup.");
  if (msg.type==="inspect" && adminPage((await chrome.tabs.get(msg.tabId)).url)) {
    // Client navigation and installing while the dashboard is open skip static scripts.
    await chrome.scripting.executeScript({target:{tabId:msg.tabId},files:["admin.js"]});
    return {message:"Assistant detected. Open Directory orders, choose a directory and connect the task. Use this popup on the directory form."};
  }
  if (msg.type==="stop") {
    await session.remove("watch");
    return {message:"Automatic capture off."};
  }
  const {tab,job,origin} = await context(msg.tabId);
  if (msg.type==="inspect") return {name:job.fields.name,domain:job.domain,key:job.key};
  if (msg.key!==job.key) throw Error("Task changed. Reopen the popup.");
  if (msg.type==="capture") return capture(tab.id,msg.key);
  if (msg.type!=="fill") throw Error("Unknown action.");
  const pagePath = url => new URL(url).pathname.replace(/\/+$/, "");
  if (pagePath(tab.url)!==pagePath(job.url)) throw Error("Navigate to the reviewed submission page before filling.");
  const [result] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:fillForm,args:[job.fields,origin,new URL(tab.url).pathname]});
  await session.remove("watch");
  await chrome.action.setBadgeText({tabId:tab.id,text:""});
  if(msg.watch) {
    const until = Date.now()+5*60*1000;
    await session.set({watch:{origin,tabId:tab.id,until,key:job.key}});
    await chrome.scripting.executeScript({target:{tabId:tab.id},func:watchConfirmation,args:[origin,until]});
  }
  const count = result?.result || 0;
  return {message:(count ? count+" fields filled. Review and submit manually." : "No empty matching fields. Use Copy listing fields in the dashboard.")+(msg.watch?" Watching for confirmation for 5 minutes.":"")};
}

chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(sender.id!==chrome.runtime.id) return;
  handle(msg,sender).then(respond).catch(e=>respond({error:e.message}));
  return true;
});
chrome.tabs.onUpdated.addListener(async (tabId,change,tab)=>{
  if(change.status!=="complete") return;
  const {watch}=await session.get("watch");
  if(!watch || watch.tabId!==tabId) return;
  if(Date.now()>=watch.until || !tab.url || new URL(tab.url).origin!==watch.origin) return session.remove("watch");
  await chrome.scripting.executeScript({target:{tabId},func:watchConfirmation,args:[watch.origin,watch.until,true]}).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(async tabId=>{
  const {admin,watch}=await session.get(["admin","watch"]);
  if(admin===tabId) await session.remove(["admin","watch"]);
  else if(watch?.tabId===tabId) await session.remove("watch");
});
