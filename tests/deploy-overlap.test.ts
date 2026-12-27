import test from "node:test";
import assert from "node:assert/strict";
import { renderHereWhenVersionsClash } from "../worker/deploy-overlap";

const answer = (build: string, status = 200) => new Response(build, { status, headers: { "x-vinext-build-id": build } });
const props = { expectedResponseStageBuildIdentity: "new" };
type Calls = { local: number; purged: unknown[]; waited: number; ctx?: { props?: unknown } };

function setup(remote: () => Response) {
  const calls: Calls = { local: 0, purged: [], waited: 0 };
  class Local {
    constructor(ctx: object) { calls.ctx = ctx; }
    async fetch() { calls.local++; return answer("new"); }
  }
  const other = () => "other export";
  const ctx = {
    waitUntil() { calls.waited++; },
    passThroughOnException() {},
    exports: {
      other,
      VinextCachedResponse: () => ({ fetch: async () => remote(), purge: (tags: unknown) => calls.purged.push(tags) }),
    },
  };
  const wrapped = renderHereWhenVersionsClash(ctx, {}, Local as never);
  const stage = (wrapped.exports.VinextCachedResponse as unknown as (o: object) => { fetch(r: Request): Promise<Response>; purge(t: unknown): void })({ props });
  return { calls, wrapped, stage, other };
}
const page = () => new Request("https://thelaunchfeed.com/pricing");

test("a page the other version refuses is rendered here", async () => {
  for (const refusal of [answer("old", 503), answer("old", 400), new Response(null, { status: 503 })]) {
    const { calls, stage } = setup(() => refusal);
    const res = await stage.fetch(page());
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "new");
    assert.equal(calls.local, 1);
    assert.equal(calls.ctx?.props, props);
  }
});

test("the same version's answer is used as it is, errors included", async () => {
  for (const status of [200, 404, 500, 503]) {
    const { calls, stage } = setup(() => answer("new", status));
    assert.equal((await stage.fetch(page())).status, status);
    assert.equal(calls.local, 0);
  }
});

test("cache updates and the rest of the context still reach the real thing", () => {
  const { calls, wrapped, stage, other } = setup(() => answer("new"));
  stage.purge({ tags: ["a"] });
  assert.deepEqual(calls.purged, [{ tags: ["a"] }]);
  wrapped.waitUntil();
  assert.equal(calls.waited, 1);
  assert.equal(wrapped.exports.other, other);
  const plain = { waitUntil() {}, passThroughOnException() {} };
  assert.equal(renderHereWhenVersionsClash(plain, {}, class {} as never), plain);
});
