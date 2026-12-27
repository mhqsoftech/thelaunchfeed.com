import test from "node:test";
import assert from "node:assert/strict";
import { Script } from "node:vm";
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
