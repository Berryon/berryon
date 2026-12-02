import assert from "node:assert/strict";
import test from "node:test";
import { getLoginRedirectTarget } from "./login-redirect";

test("getLoginRedirectTarget preserves pathname search and hash", () => {
  assert.equal(
    getLoginRedirectTarget({
      pathname: "/explore/community-work",
      search: "?asset=asset-1",
      hash: "#details",
    }),
    "/explore/community-work?asset=asset-1#details",
  );
});

test("getLoginRedirectTarget falls back to the app home without a pathname", () => {
  assert.equal(getLoginRedirectTarget(null), "/app");
});

test("home login preserves the marked guest draft and other URL fields", () => {
  const result = new URL(
    getLoginRedirectTarget({
      pathname: "/app",
      search: "?intent=original&tab=skills&resumeDraft=1",
      hash: "#compose",
    }),
    "https://berryon.ai",
  );
  assert.equal(result.searchParams.get("intent"), "original");
  assert.equal(result.searchParams.get("resumeDraft"), "1");
  assert.equal(result.searchParams.get("tab"), "skills");
  assert.equal(result.hash, "#compose");
});

test("same-tab login restores a local tool URL and rejects external return paths", () => {
  const search = (returnTo: string) => new URLSearchParams({ returnTo }).toString();
  const tool = "/tools/test?draft=keep#details";
  assert.equal(getLoginRedirectTarget(null, search(tool)), tool);
  for (const path of [
    "https://elsewhere.test",
    "//elsewhere.test",
    "/\\elsewhere.test",
    "/a/..//elsewhere.test",
  ]) {
    assert.equal(getLoginRedirectTarget(null, search(path)), "/app");
  }
});
