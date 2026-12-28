import assert from "node:assert/strict";
import { test } from "node:test";
import { getTemplate } from "@/app/admin/emailTemplates";
import { absUrl } from "@/lib/email/layout";

const render = (item: { name: string; tagline: string; votes: number; slug?: string }) => {
  const template = getTemplate("weekly-digest");
  const vars = { digestItems: [item], launchCount: 1 };
  return { html: template.render(vars), text: template.text(vars) };
};

test("the weekly newsletter links each product to its page", () => {
  const { html, text } = render({ name: "Day & <Book>", tagline: "Calendar", votes: 7, slug: "day-book" });
  const url = absUrl("/product/day-book");
  assert.match(html, new RegExp(`<a href="${url}"[^>]*>Day &amp; &lt;Book&gt;</a>`));
  assert.ok(text.includes(url));
});

test("a newsletter queued before links were added still renders", () => {
  const { html, text } = render({ name: "Daybook", tagline: "Calendar", votes: 7 });
  assert.ok(html.includes(">Daybook</p>"));
  assert.ok(!html.includes("/product/") && !text.includes("undefined"));
});
