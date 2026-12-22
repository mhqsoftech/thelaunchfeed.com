import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fillForm,watchConfirmation } from "../extensions/directory-assistant/forms.mjs";
const dir=new URL("../extensions/directory-assistant/",import.meta.url);
const origin="https://directory.test";
const location={origin,pathname:"/submit",href:origin+"/submit"};
test("extension scope is limited and customer tabs cannot register",()=>{
  const manifest=JSON.parse(readFileSync(new URL("manifest.json",dir),"utf8"));
  assert.equal(manifest.host_permissions,undefined);
  assert.deepEqual(manifest.permissions,["activeTab","scripting","storage"]);
  for(const pattern of manifest.content_scripts[0].matches) assert.ok(pattern.endsWith("/admin*"));
  const admin=readFileSync(new URL("admin.js",dir),"utf8");
  vm.runInNewContext(admin,{location:{pathname:"/directory-orders"}});
});
test("field matching is restricted to the right page, empty fields, and safe field types",()=>{
  class Field {
    constructor(name,type="text",value=""){this.name=name;this.type=type;this.content=value;this.validity={valid:true};}
    getAttribute(){return null;}
    get value(){return this.content;}
    set value(v){this.content=v;}
    getClientRects(){return [{}];}
    checkVisibility(){return true;}
    matches(){return false;}
    closest(){return false;}
    dispatchEvent(){}
  }
  const items=[new Field("toolName"),new Field("website_url","url"),new Field("email","email"),
    new Field("yourName"),new Field("newsletter","checkbox"),new Field("description","text","Existing"),
    new Field("company_name","hidden"),new Field("badgeUrl"),new Field("supportEmail","email"),
    new Field("shortDescription"),new Field("description","password"),new Field("confirm_url")];
  const ctx={HTMLInputElement:Field,HTMLSelectElement:class {},document:{querySelectorAll:()=>items},Event,location,
    fields:{name:"Demo",website:"https://demo.org",contact:"demo@demo.org",description:"Brief",tagline:"Demo app"}};
  const run=(host,path)=>vm.runInNewContext("("+fillForm.toString()+")(fields,host,path)",{...ctx,host,path});
  assert.equal(run("https://unrelated.test","/submit"),0);
  assert.equal(run(origin,"/other"),0);
  assert.equal(run(origin,"/submit"),4);
  assert.deepEqual(items.map(i=>i.value),["Demo","https://demo.org","","","","Existing","","","demo@demo.org","Demo app","",""]);
});
test("automatic proof signal is bounded and tied to a visible confirmation",()=>{
  let tick, sent=0;
  const document={hidden:true,hasFocus:()=>true,body:{innerText:"Submission received"}};
  const ctx={location,origin,document,chrome:{runtime:{sendMessage:async()=>{sent++;}}},setInterval:fn=>{tick=fn;},clearInterval:()=>{}};
  vm.runInNewContext("("+watchConfirmation.toString()+")(origin,Date.now()+5000)",ctx);
  tick(); assert.equal(sent,0);
  document.hidden=false; tick(); assert.equal(sent,0);
  document.body.innerText="Submit your tool"; tick(); assert.equal(sent,0);
  document.body.innerText="Thank you for submitting"; tick(); assert.equal(sent,1);
});

test("worker requires a verified admin, current task, reviewed form and focused proof tab", async () => {
  const store = {};
  const tab = { id: 2, active: true, windowId: 1, url: location.href };
  let receive, job, scripts = 0, shots = 0, attached = 0, focused = true;
  const popup = "chrome-extension://assistant/popup.html";
  const chrome = {
    runtime: {id: "assistant", getURL: () => popup, onMessage: {addListener: fn => {receive = fn;}}},
    storage: {session: {
      get: async () => store,
      set: async data => Object.assign(store, data),
      remove: async keys => { for (const key of [keys].flat()) delete store[key]; },
    }},
    scripting: {executeScript: async () => { scripts++; return [{ result: 2 }]; }},
    windows: {get: async () => ({focused})},
    action: {setBadgeText: async () => {}},
    tabs: {
      onUpdated: {addListener() {}}, onRemoved: {addListener() {}},
      get: async () => tab, query: async () => [tab],
      sendMessage: async (id, msg) => {
        assert.equal(id, 1);
        if (msg.type === "prepare") return job;
        assert.equal(msg.key, job.key);
        assert.equal(msg.type, "proof");
        attached++;
        return {attached: true};
      },
      captureVisibleTab: async () => { shots++; return "data:image/jpeg;base64,AA=="; },
    },
  };
  const worker = readFileSync(new URL("worker.js", dir), "utf8").replace(/^import .*?;/,"");
  vm.runInNewContext(worker, {chrome, URL, fillForm, watchConfirmation});
  const send = (type, sender = {url: popup}, extra = {}) => new Promise(resolve =>
    receive({type, key:"original", tabId:2, ...extra}, {id:"assistant", frameId:0, ...sender}, resolve));
  const register = url => send("register", {url, tab:{id:1}});
  await register("https://thelaunchfeed.com/directory-orders");
  await register("https://other.test/admin");
  assert.match((await send("fill")).error, /Open the Launch Feed admin/);
  await register("https://thelaunchfeed.com/admin#orders");
  assert.match((await send("inspect")).error, /admin session/);
  job = {url:location.href, domain:"directory.test", key:"changed", fields:{name:"Demo"}};
  assert.match((await send("capture")).error, /Task changed/);
  job.key = "original";
  tab.url = "https://other.test/submit";
  assert.match((await send("fill")).error, /selected form/);
  tab.url = origin + "/other";
  assert.match((await send("fill")).error, /reviewed submission page/);
  focused = false;
  assert.match((await send("capture")).error, /Keep the confirmation visible/);
  assert.equal(scripts + shots + attached, 0);
  focused = true;
  tab.url = location.href;
  await send("fill", undefined, {watch:true});
  assert.equal(scripts, 2);
  const until = store.watch.until;
  await send("confirmation", {tab, origin}, {until:until-1});
  await send("confirmation", {tab, origin:"https://other.test"}, {until});
  assert.equal(shots, 0);
  await send("confirmation", {tab, origin}, {until});
  assert.equal(shots, 1);
  assert.equal(attached, 1);
  assert.equal(store.watch, undefined);
});
