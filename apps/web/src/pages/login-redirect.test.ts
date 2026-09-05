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
