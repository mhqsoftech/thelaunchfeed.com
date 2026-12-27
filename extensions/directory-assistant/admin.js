// The dashboard is the whole admin subdomain page, or /admin on a local copy of the site.
globalThis.tlfOnDashboard ??= () => location.pathname === (location.hostname === "admin.thelaunchfeed.com" ? "/" : "/admin");
if (tlfOnDashboard() && (location.hostname !== "localhost" || location.port === "3000") && !globalThis.tlfAssistantInstalled) {
  globalThis.tlfAssistantInstalled = true;
  // Checking the version never claims another tab's active task.
  document.addEventListener("tlf-assistant-probe", () => {
    if (tlfOnDashboard() && chrome.runtime.id)
      document.dispatchEvent(new CustomEvent("tlf-assistant-ready", {detail:chrome.runtime.getManifest().version}));
  });
  document.addEventListener("tlf-assistant-activate", async event => {
    const button = event.target;
    if (!tlfOnDashboard() || !button.matches?.("[data-assistant-connect]")) return;
    try {
      const result = await chrome.runtime.sendMessage({type:"register"});
      if (result?.registered && tlfOnDashboard())
        button.dispatchEvent(new Event("tlf-assistant-connected"));
    } catch { /* The dashboard shows recovery instructions on timeout. */ }
  });
  chrome.runtime.onMessage.addListener((request, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    if (request.type === "disconnect") {
      document.dispatchEvent(new Event("tlf-assistant-disconnected"));
      respond({});
      return;
    }
    if (!["prepare", "proof"].includes(request.type)) return;
    const active = () => document.querySelector("[data-directory-assistant]");
    async function handle() {
      const panel = active();
      if (!panel || !tlfOnDashboard()) return null;
      const selected = panel.dataset.directoryAssistant;
      const binding = JSON.parse(selected);
      const response = await fetch("/api/directory-orders/assistant", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ ...binding, action:"fields" }), cache:"no-store", redirect:"error"
      });
      if (!response.ok) return null;
      const job = await response.json();
      if (!tlfOnDashboard() || active() !== panel || panel.dataset.directoryAssistant !== selected) return null;
      const key = JSON.stringify([job.orderId, job.taskId, job.version, job.domain, job.url]);
      if (request.type === "prepare") return { ...job, key };
      if (key !== request.key || !request.data.startsWith("data:image/jpeg;base64,")) return null;
      const file = panel.querySelector('input[name="proof"]');
      if (!file || file.files.length || file.disabled) return null;
      const bytes = Uint8Array.from(atob(request.data.split(",")[1]), c => c.charCodeAt(0));
      if (bytes.length > 4000000) return null;
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "confirmation.jpg", {type:"image/jpeg"}));
      file.files = transfer.files;
      file.dispatchEvent(new Event("change", {bubbles:true}));
      return { attached:true };
    }
    handle().then(respond).catch(() => respond(null));
    return true;
  });
  document.dispatchEvent(new Event("tlf-assistant-installed"));
}
