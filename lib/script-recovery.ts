/**
 * Repairs a page whose scripts went missing around a deploy.
 *
 * Each deploy replaces the files under /_next/static. While it spreads, a new
 * page can reach a server still on the old version, and a tab left open asks for
 * files that are gone. Either way the file is a 404 the browser keeps for a year,
 * so the "This page couldn't load" screen survives an ordinary reload.
 *
 * This downloads the failed files again past the browser's copy, then reloads.
 * It acts only while the page first loads or once the whole page has been
 * replaced by the error screen, so nobody loses a half-filled form. It is inline
 * in <head> because the scripts it repairs can't be relied on to run it.
 */
export const scriptRecoveryScript = `(function(){
var KEY="tlf-script-recovery",WAITS=[0,2000,5000,10000],failed={},busy=false;
function ours(u){return typeof u==="string"&&u.indexOf(location.origin+"/_next/static/")===0}
function attempt(){
try{var s=JSON.parse(sessionStorage.getItem(KEY)||"{}");if(!s.at||Date.now()-s.at>120000)s={n:0};
if(s.n>=WAITS.length)return -1;var wait=WAITS[s.n];sessionStorage.setItem(KEY,JSON.stringify({n:s.n+1,at:Date.now()}));return wait}catch(e){return -1}}
function recover(){
if(busy)return;busy=true;
var seen={};performance.getEntriesByType("resource").forEach(function(r){
if(ours(r.name)){seen[r.name]=1;if(r.responseStatus>=400)failed[r.name]=1}});
Promise.all(Object.keys(Object.assign(seen,failed)).map(function(u){
return failed[u]?u:fetch(u,{cache:"force-cache"}).then(function(r){return r.ok?null:u},function(){return u})
})).then(function(all){
var bad=all.filter(Boolean),wait=bad.length?attempt():-1;
if(wait<0){busy=false;return}
setTimeout(function(){
Promise.all(bad.map(function(u){return fetch(u,{cache:"reload"})})).then(function(){location.reload()},function(){busy=false})
},wait)})}
addEventListener("error",function(e){
var t=e.target,u=t&&(t.src||t.href);if(!ours(u))return;
failed[u]=1;if(document.readyState!=="complete")recover()},true);
addEventListener("DOMContentLoaded",function(){
var gone=function(){return !document.querySelector("[data-page-shell]")};
if(gone())return recover();
var o=new MutationObserver(function(){if(gone()){o.disconnect();recover()}});
o.observe(document,{childList:true,subtree:true})})
})();`;
