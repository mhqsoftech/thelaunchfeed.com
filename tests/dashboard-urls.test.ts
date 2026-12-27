import test from "node:test";
import assert from "node:assert/strict";
import { expiredSessionCookies, sharedSessionCookies, withoutHostOnlySession } from "../lib/session-cookies";

// Read when the module loads, so everything using it is imported afterwards.
process.env.NEXT_PUBLIC_APP_URL = "https://thelaunchfeed.com";
const load = async () => {
  const { proxy } = await import("../proxy");
  const { NextRequest } = await import("next/server");
  return (url: string, headers: Record<string, string> = {}, method = "GET") =>
    proxy(new NextRequest(url, { method, headers: { host: new URL(url).host, ...headers } }));
};
const rewrite = (res: Response) => res.headers.get("x-middleware-rewrite");

test("only the live site and tlf.localhost have dashboard subdomains", async () => {
  const { dashboardUrls } = await import("../lib/dashboard-urls");
  const live = dashboardUrls("https://thelaunchfeed.com/");
  assert.equal(live.admin, "https://admin.thelaunchfeed.com");
  assert.equal(live.user, "https://user.thelaunchfeed.com");
  assert.equal(live.cookieDomain, "thelaunchfeed.com");
  assert.equal(live.siteUrl("/submit"), "https://thelaunchfeed.com/submit");
  assert.equal(live.hostOf("admin.thelaunchfeed.com.evil.test"), null);
  assert.equal(live.hostOf("evil.thelaunchfeed.com"), null);
  assert.equal(dashboardUrls("http://tlf.localhost:3001").user, "http://user.tlf.localhost:3001");
  for (const url of ["http://localhost:3000", "https://preview.vercel.app"]) {
    const plain = dashboardUrls(url);
    assert.equal(plain.enabled, false);
    assert.equal(plain.cookieDomain, undefined);
    assert.equal(plain.siteUrl("/submit"), "/submit");
    assert.equal(plain.hostOf(new URL(url).host), null);
  }
});

test("the old addresses lead to the subdomains and bring the sign-in along", async () => {
  const send = await load();
  const admin = send("https://thelaunchfeed.com/admin?directoryOrder=a1");
  assert.equal(admin.status, 307);
  assert.equal(admin.headers.get("location"), "https://admin.thelaunchfeed.com/?directoryOrder=a1");
  assert.deepEqual(admin.headers.getSetCookie(), []);

  const profile = send("https://thelaunchfeed.com/profile?tab=saved", { cookie: "a=b; __Secure-tlf.session_token=tok.sig%3D" });
  assert.equal(profile.headers.get("location"), "https://user.thelaunchfeed.com/?tab=saved");
  assert.match(profile.headers.get("cache-control") ?? "", /no-store/);
  const [old, shared, ...rest] = profile.headers.getSetCookie();
  assert.match(old, /^__Secure-tlf\.session_token=; .*Max-Age=0;(?!.*Domain)/);
  assert.match(shared, /^__Secure-tlf\.session_token=tok\.sig%3D; .*Domain=thelaunchfeed\.com; HttpOnly; SameSite=Lax; Secure$/);
  assert.deepEqual(rest, []);
});

test("each subdomain serves its dashboard only", async () => {
  const send = await load();
  const path = (res: Response) => new URL(rewrite(res)!).pathname;
  const admin = send("https://admin.thelaunchfeed.com/?directoryOrder=a1");
  assert.equal(path(admin), "/admin");
  assert.equal(new URL(rewrite(admin)!).search, "?directoryOrder=a1");
  assert.equal(admin.headers.get("x-robots-tag"), "noindex");
  assert.equal(path(send("https://admin.thelaunchfeed.com/", {}, "POST")), "/admin");
  assert.equal(path(send("https://user.thelaunchfeed.com/")), "/profile");
  assert.equal(path(send("https://user.thelaunchfeed.com/@min_haj?tab=settings")), "/profile");
  for (const [from, to] of [
    ["https://admin.thelaunchfeed.com/@name", "https://thelaunchfeed.com/@name"],
    ["https://admin.thelaunchfeed.com/submit?edit=1", "https://thelaunchfeed.com/submit?edit=1"],
    ["https://user.thelaunchfeed.com/handler/sign-in", "https://thelaunchfeed.com/handler/sign-in"],
    ["https://user.thelaunchfeed.com//evil.test", "https://thelaunchfeed.com//evil.test"],
  ]) {
    const res = send(from);
    assert.equal(res.status, 307);
    assert.equal(res.headers.get("location"), to);
  }
});

test("the main site keeps its own pages and Markdown views", async () => {
  const send = await load();
  assert.equal(rewrite(send("https://thelaunchfeed.com/")), null);
  assert.equal(new URL(rewrite(send("https://thelaunchfeed.com/?week=2026-W50"))!).pathname, "/weeks");
  assert.equal(new URL(rewrite(send("https://thelaunchfeed.com/about?format=md"))!).pathname, "/api/md/about");
  assert.equal(rewrite(send("https://thelaunchfeed.com/handler/sign-in?format=md")), null);
  // A test address serves /admin itself.
  assert.equal(send("https://test.workers.dev/admin").headers.get("location"), null);
});

test("a new sign-in drops the main-site-only cookie, and sign-out clears both", async () => {
  const signedIn = withoutHostOnlySession(new Response("{}", {
    status: 201,
    headers: [["set-cookie", "__Secure-tlf.session_token=new; Domain=thelaunchfeed.com"], ["set-cookie", "x=1"]],
  }));
  assert.equal(signedIn.status, 201);
  const [first, second, third] = signedIn.headers.getSetCookie();
  assert.match(first, /^__Secure-tlf\.session_token=; Path=\/; Max-Age=0; HttpOnly/);
  assert.match(second, /=new; Domain/);
  assert.equal(third, "x=1");
  const untouched = new Response("{}", { headers: { "set-cookie": "x=1" } });
  assert.equal(withoutHostOnlySession(untouched), untouched);

  assert.equal(expiredSessionCookies("thelaunchfeed.com").filter((c) => c.includes("Domain=thelaunchfeed.com") && c.includes("Max-Age=0")).length, 4);
  assert.deepEqual(sharedSessionCookies(null, "thelaunchfeed.com"), []);
});

test("the user dashboard can be prepared on hover, admin only downloaded", async () => {
  const { dashboardUrls } = await import("../lib/dashboard-urls");
  const rules = JSON.parse(dashboardUrls("https://thelaunchfeed.com").speculationRules!);
  assert.equal(rules.prerender[0].where.href_matches, "https://thelaunchfeed.com/profile*");
  assert.equal(rules.prefetch[0].where.href_matches, "https://thelaunchfeed.com/admin*");
  assert.equal(dashboardUrls("http://localhost:3000").speculationRules, null);

  const send = await load();
  const mode = (url: string) => send(url).headers.get("supports-loading-mode");
  assert.equal(mode("https://user.thelaunchfeed.com/"), "credentialed-prerender");
  assert.equal(mode("https://admin.thelaunchfeed.com/"), null);
});
