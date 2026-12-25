export function fillForm(fields, expected, path) {
  if (location.origin !== expected || location.pathname !== path) return 0;
  const patterns = [
    ["pricingUrl", /\bpricing (page|url|link)\b/],
    ["demo", /\b(video|demo|youtube) (url|link)\b/],
    ["github", /\b(github|repository)( url| link)?\b/],
    ["tagline", /\b(tagline|tag line|short description|one line description|one line|one liner|headline|one sentence)\b/],
    ["description", /\b(description|overview|what does (your|this|the) (tool|product) do|what does it do|what does your tool do)\b/],
    ["name", /\b(product|app|company|startup|website|api|agent|software|project|tool|site|business) (name|title)\b/],
    ["website", /^(?:(?:official|product|tool|website|startup|company|site|app|project|your|homepage) )*(website|url|site|homepage|website link|link to product)$/],
    ["contact", /\b(support|business|public|product|company) (contact )?email\b/],
    ["keywords", /\b(keywords|tags)\b/],
    ["features", /\b(key features|main features)\b/],
    ["audience", /\b(target audience|ideal users|target users)\b/],
    ["pricing", /\b(pricing model|pricing type)\b/],
    ["category", /^(tool |primary |product )?category$/],
  ];
  let count = 0;
  for (const field of document.querySelectorAll("input, textarea, select")) {
    if (field.value.trim() || field.disabled || field.readOnly || !field.getClientRects().length ||
      field.matches(":disabled, [aria-hidden=true]") || field.closest("[hidden],[inert],[aria-hidden=true]") ||
      (field instanceof HTMLInputElement && !["text","url","email"].includes(field.type)) ||
      field.form?.querySelector("input[type=password]") || !field.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
    const labels = [field.getAttribute("aria-label"), ...Array.from(field.labels || [],l=>l.innerText), field.name, field.id, field.placeholder]
      .filter(Boolean).map(s=>s.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase().replace(/[^a-z0-9]+/g," ").trim());
    if (/\b(password|captcha|newsletter|search|author|owner|submitter|login|referral|reciprocal|backlink|badge|social|confirm|private|honeypot|logo|image|screenshot|coupon|affiliate|terms|token|billing|subscribe)\b/.test(labels.join(" "))) continue;
    const match = patterns.find(([, re])=>labels.some(s=>re.test(s)));
    if (field.form && new URL(field.form.action, location.href).origin !== expected) continue;
    let value = fields[match?.[0]];
    if (typeof value !== "string" || !value || (field.maxLength > 0 && value.length > field.maxLength)) continue;
    if (field instanceof HTMLSelectElement) {
      value = [...field.options].find(o=>!o.disabled && o.text.trim().toLowerCase()===value.toLowerCase())?.value;
      if (!value) continue;
    }
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),"value")?.set;
    if (!setter) continue;
    setter.call(field,value);
    if (!field.validity.valid) { setter.call(field,""); continue; }
    field.dispatchEvent(new Event("input",{bubbles:true}));
    field.dispatchEvent(new Event("change",{bubbles:true}));
    count++;
  }
  return count;
}

export function watchConfirmation(origin, until, afterNavigation = false) {
  if (location.origin !== origin || Date.now() >= until) return;
  clearInterval(globalThis.tlfWatch);
  const success = /(?:thank you|thanks) for (?:your submission|submitting)|(?:submission|listing|tool|product) (?:has been |was )?(?:successfully )?(?:submitted|received|queued for review)|submitted successfully|submission successful/i;
  const confirmation = () => success.exec(document.body?.innerText || "")?.[0];
  // Ignore success copy already on the form, such as an example or old alert.
  let existing = afterNavigation ? undefined : confirmation();
  globalThis.tlfWatch = setInterval(() => {
    if (location.origin !== origin || Date.now() >= until) return clearInterval(globalThis.tlfWatch);
    if (document.hidden || !document.hasFocus()) return;
    const message = confirmation();
    if (!message) { existing = undefined; return; }
    if (message === existing) return;
    clearInterval(globalThis.tlfWatch);
    chrome.runtime.sendMessage({type:"confirmation",until}).catch(()=>{});
  },1000);
}
