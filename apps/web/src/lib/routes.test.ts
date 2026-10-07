import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { matchRoutes } from "react-router";
import { appRoutes } from "./app-route-config";
import { getNewCanvasRoute, ROUTES } from "./routes";

const appSource = readFileSync(resolve(import.meta.dirname, "../App.tsx"), "utf8");

test("session-aware home uses the app route", () => {
  assert.equal(ROUTES.HOME, "/app");
});

test("explore index route is owned by the app", () => {
  assert.equal(ROUTES.EXPLORE, "/explore");
});

test("moodboards are a standalone app route", () => {
  assert.equal(ROUTES.MOODBOARDS, "/moodboards");
  assert.equal(ROUTES.MOODBOARD_DETAIL, "/moodboards/:id");
});

test("legacy getting started route redirects publicly to the feature guide", () => {
  assert.equal(ROUTES.SHOWCASE_GETTING_STARTED, "/showcase/getting-started");
  assert.equal(
    matchRoutes(appRoutes(), ROUTES.SHOWCASE_GETTING_STARTED)?.at(-1)?.route.id,
    "gettingStarted",
  );
  assert.match(appSource, /getFeatureGuideUrl\("legacy_route"\)/);
  assert.doesNotMatch(appSource, /ShowcaseGettingStartedPage/);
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
