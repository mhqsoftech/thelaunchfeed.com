import assert from "node:assert/strict";
import test from "node:test";
import { reviewFlags } from "../lib/review-flags";

const flags = (name: string, tagline: string, description = "") => reviewFlags({ name, tagline, description, tags: [] });

test("manipulation tools are held for review", () => {
  assert.deepEqual(flags("Solana Volume & Bump Bot", "Boost your token"), ["Market manipulation"]);
  assert.deepEqual(flags("X", "Automated wash trading for new coins"), ["Market manipulation"]);
  assert.deepEqual(flags("GrowFast", "Buy Instagram followers instantly"), ["Fake engagement"]);
  assert.deepEqual(flags("UpBot", "The upvote bot for launches"), ["Fake engagement"]);
  assert.deepEqual(flags("AccShop", "Bulk verified Gmail accounts"), ["Account abuse"]);
});

test("ordinary products are not held", () => {
  for (const [name, tagline, description] of [
    ["ChartBot", "A Slack bot that reports trading volume", "Track volume across exchanges."],
    ["Reviewly", "Collect customer reviews and reply faster", "Sell more with honest reviews on your site."],
    ["Ledger", "Accounting for small teams", "Connect bank accounts and send invoices in bulk."],
    ["ViewCount", "YouTube analytics", "See views, likes and subscribers in one place."],
    ["Bumpr", "Version bump tool for npm", "Bump versions and publish a changelog."],
    ["LikeMinded", "Find co-founders", "Sell to people who like your product."],
  ]) {
    assert.deepEqual(flags(name, tagline, description), [], name);
  }
});
