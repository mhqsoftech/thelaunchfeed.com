const el=id=>document.getElementById(id);
let key, tabId;
async function request(type) {
  el("fill").disabled=el("capture").disabled=true;
  try {
    const result=await chrome.runtime.sendMessage({type,key,tabId,watch:el("watch").checked});
    if(result.error) throw Error(result.error);
    if(result.key) {
      key=result.key;
      el("product").textContent=result.name;
    }
    el("status").textContent=result.message || result.domain;
  } catch(e) {
    el("status").textContent=e.message;
  }
  el("fill").disabled=el("capture").disabled=!key;
}
for(const type of ["fill","capture","stop"]) el(type).onclick=()=>request(type);
chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>{
  tabId=tab.id;
  request("inspect");
});
