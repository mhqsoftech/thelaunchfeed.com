import assert from "node:assert/strict";
import { test } from "node:test";
import { extractDirectoryListing } from "../app/lib/autofill/extractor";
import { normalizeProductUrl } from "../app/lib/autofill/normalize";
import { directoryFields } from "../lib/directory-orders/shared";

test("directory autofill only suggests public fields and sourced links", async t => {
  const origin = "https://example.org";
  assert.equal(normalizeProductUrl(" example.org "), origin);
  assert.equal(normalizeProductUrl("github.com/org/project"), "https://github.com/org/project");
  assert.equal(normalizeProductUrl("not a website"), null);
  const primary = {
    title: "Example", description: "Simple calendars", text: "Team calendars",
    anchorSections: {}, url: origin, emails: ["hello@example.org"], socials: [],
    html: '<a href="/pricing">Plans</a><iframe src="https://www.youtube.com/watch?v=demo123&amp;ref=home"></iframe><a href="/press/logo.png">Press</a>',
  };
  const key = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "fixture";
  t.after(() => {
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
  });
  const demoUrl = "https://www.youtube.com/watch?v=demo123";
  const pricingUrl = origin + "/pricing";
  const answer = {
    name: "Example", pricing: "Free", pricingUrl, demoUrl, contact: "hello@example.org",
    socialUrl: origin + "/pric", githubUrl: "https://github.com/invented/example",
    assetUrl: origin + "/press/logo.png", logoUrl: origin + "/logo.png",
    screenshots: ["photo"], notes: "private", exclusions: "skip", authorized: true,
  };
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.response_format.json_schema.schema.required, directoryFields);
    assert.equal(body.store, false);
    assert.ok(body.messages[1].content.includes(demoUrl));
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
  });
  const crawl = { origin, pages: [primary], primary, robotsAllowed: true };
  const expected = { name: "Example", pricing: "Free", pricingUrl, demoUrl };
  assert.deepEqual(await extractDirectoryListing(origin, crawl, null), { ...expected, contact: answer.contact });
  answer.contact = "invented@example.org";
  assert.deepEqual(await extractDirectoryListing(origin, crawl, null), expected);
});
