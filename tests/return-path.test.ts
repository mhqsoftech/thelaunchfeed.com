import assert from "node:assert/strict";
import test from "node:test";
import { safeReturnPath } from "../lib/return-path";

test("sign-in keeps paths on this site", () => {
  for (const path of [
    "/", "/admin", "/spotlight/book", "/submit?auto_submit=1",
    "/api/directory-orders/proof/abc123", "/directory-orders?order=a%20b",
    "/product/caf%C3%A9?ref=//example.com#reviews",
  ]) assert.equal(safeReturnPath(path), path);
});

test("sign-in never returns to another site", () => {
  for (const value of [
    "//example.com/x", "///example.com", "/\\example.com", "\\\\example.com", "/\\/example.com",
    "/\t/example.com", "/\n/example.com", "/\r\\example.com", "\t//example.com",
    "/.//example.com", "/x/..//example.com", "/%2e//example.com", "/./\\example.com",
    "https://example.com", "javascript:alert(1)", "example.com", "//", "//[", "",
    null, undefined, ["/admin", "//example.com"],
  ]) assert.equal(safeReturnPath(value), "/profile", JSON.stringify(value));
});

// The browser resolves the returned value once more, so check the final address.
test("the returned address stays on the live origin", () => {
  const site = "https://thelaunchfeed.com";
  const parts = ["/", "\\", "\t", "\n", ".", "..", "@", "%2f", "example.com"];
  for (const a of parts) for (const b of parts) for (const c of parts) for (const d of parts)
    assert.equal(new URL(safeReturnPath("/" + a + b + c + d), site).origin, site, JSON.stringify([a, b, c, d]));
});
