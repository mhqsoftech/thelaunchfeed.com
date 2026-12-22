if (location.pathname === "/admin" && (location.hostname !== "localhost" || location.port === "3000")) {
  chrome.runtime.onMessage.addListener((request, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !["prepare", "proof"].includes(request.type)) return;
    const active = () => document.querySelector("[data-directory-assistant]");
    async function handle() {
      const panel = active();
      if (!panel || location.pathname !== "/admin") return null;
      const selected = panel.dataset.directoryAssistant;
      const binding = JSON.parse(selected);
      const response = await fetch("/api/directory-orders/assistant", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ ...binding, action:"fields" }), cache:"no-store", redirect:"error"
      });
      if (!response.ok || active()?.dataset.directoryAssistant !== selected) return null;
      const job = await response.json();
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
  chrome.runtime.sendMessage({type:"register"}).catch(()=>{});
}
