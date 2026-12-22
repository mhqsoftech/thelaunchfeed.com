// Display names are neither unique nor stable. Always use the public handle.
export function founderHandle(username: string) {
  const handle = username.trim().replace(/^@/, "").trim();
  return handle === "." || handle === ".." ? "" : handle;
}

export function founderPath(username: string) {
  const handle = founderHandle(username);
  return handle ? "/founder/" + encodeURIComponent(handle) : "/founders";
}

// Shared by the visible profile, unsaved owner preview and Person.sameAs.
export function founderLinks({ website, twitter, github }: { website: string; twitter: string; github: string }) {
  const links: { label: string; url: string }[] = [];
  if (website) {
    try {
      const url = new URL(website);
      if (/^https?:$/.test(url.protocol) && !url.username && !url.password) {
        links.push({ label: url.hostname.replace(/^www\./, ""), url: url.href });
      }
    } catch { /* A malformed website should not break the profile. */ }
  }
  for (const [label, host, raw] of [["X", "x.com", twitter], ["GitHub", "github.com", github]]) {
    let handle = raw?.trim();
    if (!handle) continue;
    if (/^https?:\/\//i.test(handle)) {
      try {
        const url = new URL(handle);
        const domain = url.hostname.replace(/^www\./, "");
        if (domain !== host && !(host === "x.com" && domain === "twitter.com")) continue;
        handle = url.pathname.replace(/^\/|\/$/g, "");
      } catch { continue; }
    }
    handle = handle.replace(/^@/, "");
    if (/^[\w-]+$/.test(handle)) links.push({ label, url: `https://${host}/${handle}` });
  }
  return links;
}
