import assert from "node:assert/strict";
import { test } from "node:test";
import { pickProtectedDetails, publicDetails, stripProtectedDetails } from "@/lib/free-launch";
import { getNext6AmIstRelease } from "@/lib/schedule";

test("a maker can't clear or fake the sent-back mark on a rejected launch", () => {
  assert.deepEqual(stripProtectedDetails({ sentBack: false, launchTier: 5 }), { launchTier: 5 });
  assert.deepEqual(pickProtectedDetails({ sentBack: true, launchTier: 5 }), { sentBack: true });
  assert.deepEqual(publicDetails({ sentBack: true, launchTier: 5 }), { launchTier: 5 });
});

test("free launches wait for the next 6:00 AM IST", () => {
  const next = (iso: string) => getNext6AmIstRelease(new Date(iso)).toISOString();
  assert.equal(next("2026-12-28T00:29:59Z"), "2026-12-28T00:30:00.000Z");
  assert.equal(next("2026-12-28T00:30:00Z"), "2026-12-29T00:30:00.000Z");
  assert.equal(next("2026-12-28T18:00:00Z"), "2026-12-29T00:30:00.000Z");
});
