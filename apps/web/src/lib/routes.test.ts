import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES, getNewCanvasRoute } from "./routes";

test("session-aware home is the root route", () => {
  assert.equal(ROUTES.HOME, "/");
});

test("explore index route is owned by the app", () => {
  assert.equal(ROUTES.EXPLORE, "/explore");
});

test("moodboards are a standalone app route", () => {
  assert.equal(ROUTES.MOODBOARDS, "/moodboards");
  assert.equal(ROUTES.MOODBOARD_DETAIL, "/moodboards/:id");
});

test("new canvas route can carry marketing import media without a project id", () => {
  assert.equal(ROUTES.CANVAS_NEW, "/canvas/new");
  assert.equal(
    getNewCanvasRoute({
      importMedia: "22222222-2222-4222-8222-222222222222",
      marketingTask: "11111111-1111-4111-8111-111111111111",
    }),
    "/canvas/new?importMedia=22222222-2222-4222-8222-222222222222&marketingTask=11111111-1111-4111-8111-111111111111",
  );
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
