/**
 * Repairs a page whose scripts went missing around a deploy.
 *
 * Each deploy replaces the files under /_next/static. While it spreads, a new
 * page can reach a server still on the old version, and a tab left open asks for
 * files that are gone. Either way the file is a 404 the browser keeps for a year,
 * so the "This page couldn't load" screen survives an ordinary reload.
 *
 * While a page first loads, the file usually turns up within seconds. The page the
 * server sent stays on screen, the missing files are downloaded again past the
 * browser's copy (mend), and loading carries on. To do that this wraps
 * __webpack_chunk_load__, which vinext defines and React loads components with.
 * dynamic() components don't go through it, so they use lib/retry-import.ts.
 * It reloads only if the files stay missing, or if one was a stylesheet or the
 * app's own start-up script (the only one with an id), which can't be loaded again
 * in place. A slow stylesheet holds this script back but not the app's, so the
 * loader may already be there when it runs.
 *
 * Later on, it acts only once the error screen has replaced the whole page, so
 * nobody loses a half-filled form. It is inline in <head> because the scripts it
 * repairs can't be relied on to run it.
 */
export const scriptRecoveryScript = `(function(){
var KEY="tlf-script-recovery",WAITS=[0,2000,5000,10000],GAPS=[0,500,1000,1500,2500],FIRST_LOAD=60000;
var born=Date.now(),failed={},broke=false,typed=false,restart=false,busy=false,mending=null,load=window.__webpack_chunk_load__;
function ours(u){return typeof u==="string"&&u.indexOf(location.origin+"/_next/static/")===0}
function gone(){return !document.querySelector("[data-page-shell]")}
function pause(ms){return new Promise(function(r){setTimeout(r,ms)})}
function attempt(){
try{var s=JSON.parse(sessionStorage.getItem(KEY)||"{}");if(!s.at||Date.now()-s.at>120000)s={n:0};
if(s.n>=WAITS.length)return -1;var wait=WAITS[s.n];sessionStorage.setItem(KEY,JSON.stringify({n:s.n+1,at:Date.now()}));return wait}catch(e){return -1}}
function check(urls,cache){return Promise.all(urls.map(function(u){
return fetch(u,{cache:cache}).then(function(r){return r.ok?null:u},function(){return u})
})).then(function(all){return all.filter(Boolean)})}
function missing(){
var ask={},bad=Object.keys(failed);
performance.getEntriesByType("resource").forEach(function(r){if(ours(r.name)&&!failed[r.name])ask[r.name]=1});
return check(Object.keys(ask),"force-cache").then(function(more){
bad=bad.concat(more);if(bad.length)broke=true;return bad})}
function mend(){
return mending=mending||missing().then(function next(bad,i){
i=i||0;if(!bad.length){failed={};return true}
if(i>=GAPS.length)return false;
return pause(GAPS[i]).then(function(){return check(bad,"reload")}).then(function(left){return next(left,i+1)})
}).then(function(ok){mending=null;return ok},function(){mending=null;return false})}
function reload(){if(busy)return true;if(attempt()<0)return false;busy=true;location.reload();return true}
function persist(get){
var tries=0;
function giveUp(e){if(!broke||typed||gone()||!reload())throw e;return new Promise(function(){})}
function go(){return get().catch(function(e){
if(Date.now()-born>FIRST_LOAD)throw e;
if(++tries>3)return giveUp(e);
return mend().then(function(ok){return ok?go():giveUp(e)})})}
return go()}
function loadChunk(id){return persist(function(){return load(id)})}
window.__tlfRetryImport=persist;
Object.defineProperty(window,"__webpack_chunk_load__",{configurable:true,
get:function(){return load&&loadChunk},set:function(f){load=f}});
function replaced(){
if(busy)return;busy=true;
missing().then(function(bad){
var wait=broke?attempt():-1;
if(wait<0){busy=false;return}
return pause(wait).then(function(){return check(bad,"reload")}).then(function(){location.reload()})
}).catch(function(){busy=false})}
addEventListener("input",function(){typed=true},true);
addEventListener("error",function(e){
var t=e.target,u=t&&(t.src||t.href);if(!ours(u))return;
failed[u]=1;broke=true;if(t.rel==="stylesheet"||(t.src&&t.id))restart=true;
if(document.readyState==="complete")return;
mend().then(function(ok){if(!ok||restart)reload()})},true);
addEventListener("DOMContentLoaded",function(){
if(gone())return replaced();
var o=new MutationObserver(function(){if(gone()){o.disconnect();replaced()}});
o.observe(document,{childList:true,subtree:true})})
})();`;
