import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { founderHandle, founderPath } from "../lib/founder-links";
import { FOUNDER_LEVELS_BASE } from "../lib/founder-score";

// Load the real component and queries without initializing Next or a database connection.
function isolated<T>(file: string, mocks: Record<string, unknown>): T {
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React,
      target: ts.ScriptTarget.ES2022, esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  const modules: Record<string, unknown> = {
    react: React, "@/lib/founder-links": { founderPath, founderHandle }, ...mocks,
  };
  new Function("exports", "require", code)(exports, (key: string) => modules[key]);
  return exports as T;
}

test("leaderboard and podium links resolve by registered handle for every seed founder", async () => {
  // Read only the fixture definitions. Executing the seed script would modify a database.
  const seed = readFileSync("prisma/seed.ts", "utf8");
  const founders = [...seed.matchAll(/username: "([^"]+)",\s*name: "([^"]+)"/g)].map(([, username, name], index) => ({
    id: username, username, name, level: FOUNDER_LEVELS_BASE[0], points: 5, productsCount: 1,
    topProducts: [], totalVotes: 1, rank: index + 1,
  }));
  assert.ok(founders.some(f => f.username === "rauchg" && f.name === "Guillermo Rauch"));
  const component = isolated<{ default: React.ComponentType<{ founders: typeof founders }> }>(
    "app/founders/FoundersClientView.tsx", {
      "next/link": "a", "@/app/MainLayoutShell": React.Fragment, "@/app/data": {},
      "@/app/components/FounderLevelBadge": { FOUNDER_LEVELS: FOUNDER_LEVELS_BASE },
    });
  const markup = renderToStaticMarkup(React.createElement(component.default, { founders }));
  const urls = [...markup.matchAll(/href="(\/founder\/[^"]+)"/g)].map(([, url]) => url);
  assert.equal(urls.length, 3 * founders.length + 6);
  type Filter = { isProfilePublic: boolean; products: { some: { status: string; launchedAt: { lte: Date } } } };
  const { getPublicProfile } = isolated<typeof import("../lib/queries/user")>("lib/queries/user.ts", {
    "@/lib/db": { prisma: { user: {
      findFirst: async ({ where }: { where: { username: { equals: string }; OR: Filter[] } }) => {
        assert.equal(where.OR.length, 1);
        const [filter] = where.OR;
        assert.equal(filter.isProfilePublic, true);
        assert.equal(filter.products.some.status, "LIVE");
        assert.ok(filter.products.some.launchedAt.lte <= new Date());
        return founders.find(f => f.username === where.username.equals) ?? null;
      },
    } } },
  });
  for (const founder of founders) {
    const links = urls.filter(url => url === "/founder/" + founder.username);
    assert.equal(links.length, founder.rank <= 3 ? 5 : 3);
    const profile = await getPublicProfile(decodeURIComponent(links[0].slice("/founder/".length)));
    assert.equal(profile?.id, founder.id);
  }
  assert.equal(await getPublicProfile("guillermo-rauch"), null);
});

test("handles preserve punctuation, escape special characters and avoid empty destinations", () => {
  assert.equal(founderPath("@peer_rich"), "/founder/peer_rich");
  assert.equal(founderPath("two.names"), "/founder/two.names");
  assert.equal(founderPath("test#2"), "/founder/test%232");
  assert.equal(founderPath("  @ "), "/founders");
  assert.equal(founderPath(".."), "/founders");
});
