import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "./routes";

test("session-aware home is the root route", () => {
  assert.equal(ROUTES.HOME, "/");
});

test("legacy marketing landing remains available away from the root route", () => {
  assert.notEqual(ROUTES.LANDING, ROUTES.HOME);
});
