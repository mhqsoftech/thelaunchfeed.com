import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../lib/directory-orders/catalog.json";
import { currentReview, eligibleSites, listingCopy, ready, reviewInput } from "../lib/directory-orders/review";

test("only supported destinations are ready and a review expires after 60 days", () => {
  const now = Date.parse("2026-12-22");
  assert.deepEqual(catalog.filter(ready).map(s => s.domain), ["tooltrove.net", "businesstoolvault.com", "toolverity.com", "askpdf.top"]);
  for (const site of catalog) {
    assert.ok(site.reason && site.source.startsWith("https://"));
    assert.ok(["documented", "screened", "review", "exclude"].includes(site.status));
    assert.equal(ready(currentReview(site, now)), ready(site));
    assert.equal(ready(currentReview(site, now + 60 * 86400000)), false);
  }
  for (const domain of ["startupproject.org", "keeltools.com"]) {
    assert.equal(catalog.find(s => s.domain === domain)?.status, "exclude");
  }
});

test("match audience and respect duplicate domains, explicit exclusions and the product itself", () => {
  const order = { websiteUrl: "https://example.org", listing: { category: "AI" }, tasks: [{ id:"one", domain:"businesstoolvault.com" }] };
  const available = (id: string, exclusions = "") =>
    eligibleSites(catalog.filter(site=>["toolverity.com","businesstoolvault.com"].includes(site.domain)), { ...order, listing: { ...order.listing, exclusions } }, id).map(s => s.domain);
  assert.deepEqual(available("one"), ["toolverity.com","businesstoolvault.com"]);
  assert.deepEqual(available("two"), ["toolverity.com"]);
  assert.deepEqual(available("two", "Already listed on TOOLVERITY.COM"), []);
  assert.deepEqual(available("two", "Skip ToolVerity"), []);
  assert.deepEqual(eligibleSites(catalog.filter(site=>["toolverity.com","businesstoolvault.com"].includes(site.domain)), { ...order, websiteUrl: "https://www.toolverity.com" }, "two"), []);
});

test("directory approval needs all confirmations and a public, same-domain source", () => {
  const item = { domain: "www.acme.org", url: "https://acme.org/submit", source: "https://www.acme.org/terms",
    name: "Acme", reason: "Public submissions for developer SDKs", tags: "developers",
    quality: true, representative: true, free: true };
  assert.equal(reviewInput.parse(item).domain, "acme.org");
  for (const change of [{ quality:false }, { representative:false }, { free:false }, { url:"https://[" },
    { source: "https://unrelated.org" }, { source:"https://acme.org/?session=123" }, { url: "javascript:alert(1)" }]) {
    assert.equal(reviewInput.safeParse({ ...item, ...change }).success, false);
  }
});

test("clipboard helpers only expose public listing data", () => {
  const copy = listingCopy({ name:"Acme", websiteUrl:"https://acme.org", brief:"A developer SDK", assetUrl:null,
    listing: { notes:"internal", exclusions:"private", contact:"hello@acme.org" } });
  assert.deepEqual(copy.map(pair => pair[1]), ["Acme", "https://acme.org", "A developer SDK", "hello@acme.org"]);
});
