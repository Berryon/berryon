import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "./routes";

test("session-aware home is the root route", () => {
  assert.equal(ROUTES.HOME, "/");
});

test("app route constants do not keep a SPA-owned marketing landing", () => {
  assert.equal("LANDING" in ROUTES, false);
});

test("app route constants do not keep a SPA-owned changelog", () => {
  assert.equal("CHANGELOG" in ROUTES, false);
});

test("app route constants do not keep migrated public growth routes", () => {
  assert.equal("IMAGE_TOOLS" in ROUTES, false);
  assert.equal("PRIVACY" in ROUTES, false);
  assert.equal("TERMS" in ROUTES, false);
});
