import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext, Script } from "node:vm";
import { readFileSync } from "node:fs";
import { scriptRecoveryScript } from "../lib/script-recovery";

test("the script recovery is valid inline code", () => {
  assert.doesNotThrow(() => new Script(scriptRecoveryScript));
  assert.ok(!scriptRecoveryScript.includes("</"));
});

test("the layout runs it first and marks the page shell it watches", () => {
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /<head>\s*<script dangerouslySetInnerHTML=\{\{ __html: scriptRecoveryScript \}\} \/>/);
  assert.equal(layout.match(/data-page-shell/g)?.length, 1);
  assert.ok(scriptRecoveryScript.includes("[data-page-shell]"));
});

/** Runs the script in a stand-in page and hands back the loader React would call. */
function page(files: Record<string, number[]>, load: (id: string) => Promise<unknown>, early = false) {
  const origin = "https://thelaunchfeed.com";
  const seen = { reloads: 0, now: 0 };
  const document = { readyState: "complete", querySelector: () => ({}) };
  const listeners: Record<string, (event: object) => void> = {};
  const store = new Map<string, string>();
  const context: Record<string, unknown> = {
    location: { origin, reload: () => { seen.reloads++; } },
    document,
    performance: { getEntriesByType: () => Object.keys(files).map((name) => ({ name: origin + name })) },
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    /** Each file answers with its listed statuses in turn, then keeps the last. */
    fetch: async (url: string) => {
      const statuses = files[url.slice(origin.length)];
      return { ok: (statuses.length > 1 ? statuses.shift() : statuses[0]) === 200 };
    },
    Date: { now: () => seen.now },
    setTimeout: (run: () => void) => setImmediate(run),
    addEventListener: (type: string, run: (event: object) => void) => { listeners[type] = run; },
  };
  context.window = context;
  if (early) context.__webpack_chunk_load__ = load;
  runInNewContext(scriptRecoveryScript, context);
  if (!early) {
    assert.equal(context.__webpack_chunk_load__, undefined);
    context.__webpack_chunk_load__ = load;
  }
  return { seen, listeners, document, retryImport: context.__tlfRetryImport as typeof load, loadChunk: context.__webpack_chunk_load__ as (id: string) => Promise<unknown> };
}
const FILE = "/_next/static/chunks/a.js";
const settled = (promise: Promise<unknown>) => promise.then(() => "loaded", () => "failed");

test("a script that turns up late loads without a reload", async () => {
  let calls = 0;
  const { seen, loadChunk } = page({ [FILE]: [404, 404, 404, 200] }, async () => { if (++calls === 1) throw new Error("404"); });
  assert.equal(await settled(loadChunk("a")), "loaded");
  assert.equal(calls, 2);
  assert.equal(seen.reloads, 0);
});

test("a script that stays missing reloads instead of showing the error screen", async () => {
  const { seen, loadChunk } = page({ [FILE]: [404] }, async () => { throw new Error("404"); });
  let result = "waiting";
  void settled(loadChunk("a")).then((r) => { result = r; });
  while (!seen.reloads) await new Promise((done) => setTimeout(done, 5));
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(result, "waiting");
  assert.equal(seen.reloads, 1);
});

test("it never reloads over something the visitor typed", async () => {
  const { seen, listeners, loadChunk } = page({ [FILE]: [404] }, async () => { throw new Error("404"); });
  listeners.input({});
  assert.equal(await settled(loadChunk("a")), "failed");
  assert.equal(seen.reloads, 0);
});

test("a page open for a while, or a script with a bug, fails as usual", async () => {
  const old = page({ [FILE]: [404] }, async () => { throw new Error("404"); });
  old.seen.now = 120_000;
  assert.equal(await settled(old.loadChunk("a")), "failed");
  const bug = page({ [FILE]: [200] }, async () => { throw new Error("bug"); });
  assert.equal(await settled(bug.loadChunk("a")), "failed");
  assert.equal(old.seen.reloads + bug.seen.reloads, 0);
});

test("it keeps a loader the app set before it ran", async () => {
  let calls = 0;
  const { seen, loadChunk } = page({ [FILE]: [404, 200] }, async () => { if (++calls === 1) throw new Error("404"); }, true);
  assert.equal(await settled(loadChunk("a")), "loaded");
  assert.equal(seen.reloads, 0);
});

test("a missing start-up script or stylesheet reloads once it is back, other scripts don't", async () => {
  const src = "https://thelaunchfeed.com" + FILE;
  for (const [target, reloads] of [[{ src, id: "_R_" }, 1], [{ href: src, rel: "stylesheet" }, 1], [{ src, id: "" }, 0]] as const) {
    const { seen, listeners, document } = page({ [FILE]: [404, 200] }, async () => {});
    document.readyState = "interactive";
    listeners.error({ target });
    // Images still loading, so the page isn't "complete", must not hold it up.
    while (reloads && !seen.reloads) await new Promise((done) => setTimeout(done, 5));
    await new Promise((done) => setTimeout(done, 100));
    assert.equal(seen.reloads, reloads);
  }
});

test("dynamic() components get the same retry", async () => {
  let calls = 0;
  const load = async () => { if (++calls === 1) throw new Error("404"); };
  const { seen, retryImport } = page({ [FILE]: [404, 200] }, load);
  assert.equal(await settled((retryImport as unknown as (get: typeof load) => Promise<unknown>)(load)), "loaded");
  assert.equal(calls, 2);
  assert.equal(seen.reloads, 0);
  // Each public page's dynamic() goes through it; the admin tabs open long after the first load.
  for (const file of ["components/home/HomeFeedClient.tsx", "app/product/[slug]/ProductClientView.tsx"]) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.equal(source.match(/dynamic\(/g)?.length, source.match(/\(\) => retryImport\(\(\) => import\(/g)?.length);
  }
});
