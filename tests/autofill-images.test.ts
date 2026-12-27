import assert from "node:assert/strict";
import { test } from "node:test";
import { placeSnapshot } from "../app/submit/autofillImages";
import { fetchSiteMeta } from "../app/lib/autofill/crawler";

test("a homepage snapshot never replaces the visitor's own images", () => {
  assert.deepEqual(placeSnapshot([], "new", ""), ["new"]);
  assert.deepEqual(placeSnapshot(["mine"], "new", ""), ["mine"]);
  assert.deepEqual(placeSnapshot(["old", "mine"], "new", "old"), ["new", "mine"]);
  assert.deepEqual(placeSnapshot(["mine"], "new", "old"), ["mine"]);
});

test("the site icon prefers an SVG or the largest size, and skips mask icons", async (t) => {
  let head = "";
  t.mock.method(globalThis, "fetch", async () => new Response(`<head>${head}</head>`, { headers: { "content-type": "text/html" } }));
  const icon = async (html: string) => {
    head = html;
    return (await fetchSiteMeta("https://1.1.1.1/"))?.icon;
  };
  assert.equal(
    await icon('<link rel="icon" href="/a.svg?v=1&amp;x=2" type="image/svg+xml"><link rel="icon" href="/b.png" sizes="32x32">'),
    "https://1.1.1.1/a.svg?v=1&x=2",
  );
  assert.equal(await icon('<link rel="icon" href="/s.png" sizes="32x32"><link rel="icon" href="/l.png" sizes="192x192">'), "https://1.1.1.1/l.png");
  assert.equal(await icon('<link rel="mask-icon" href="/m.svg"><link rel="icon" href="/f.ico">'), "https://1.1.1.1/f.ico");
});
