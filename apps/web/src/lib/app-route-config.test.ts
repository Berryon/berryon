import assert from "node:assert/strict";
import test from "node:test";
import { matchRoutes } from "react-router";
import { APP_ROUTE_CONFIG, appRoutes, productionAppRoutePaths } from "./app-route-config";
import { getNodeFlowRoute, ROUTES } from "./routes";

function matchedIds(path: string, development = false) {
  return matchRoutes(appRoutes(development), path)?.map(({ route }) => route.id);
}

test("app routes retain their public, content, app and canvas layouts", () => {
  for (const [path, ids] of [
    ["/app", ["appLayout", "home"]],
    ["/app/tools", ["appLayout", "tools"]],
    ["/login", ["login"]],
    ["/register", ["register"]],
    ["/u/creator", ["contentLayout", "profile"]],
    ["/projects", ["appLayout", "projects"]],
    ["/brand-kits", ["appLayout", "brandKits"]],
    ["/brand-kits/kit", ["appLayout", "brandKitDetail"]],
    ["/assets", ["appLayout", "assets"]],
    ["/moodboards", ["appLayout", "moodboards"]],
    ["/moodboards/board", ["appLayout", "moodboardDetail"]],
    ["/explore", ["appLayout", "explore"]],
    ["/explore/work", ["exploreDetail"]],
    ["/admin", ["appLayout", "admin"]],
    ["/canvas/project", ["canvasLayout", "canvas"]],
    ["/flows/project", ["canvasLayout", "flow"]],
    ["/brand-setup/project", ["canvasLayout", "brandSetup"]],
    ["/oauth-callback", ["oauthCallback"]],
  ] as const) {
    assert.deepEqual(matchedIds(path), ids, path);
  }
});

test("static creation routes win over dynamic parameters and legacy splats", () => {
  assert.deepEqual(matchedIds("/canvas/new"), ["canvasLayout", "canvasNew"]);
  assert.deepEqual(matchedIds("/flows/new"), ["canvasLayout", "flowNew"]);
  assert.deepEqual(matchRoutes(appRoutes(), getNodeFlowRoute("project-1"))?.at(-1)?.params, {
    id: "project-1",
  });
  assert.equal(getNodeFlowRoute("project/1"), "/flows/project%2F1");
  assert.deepEqual(matchedIds("/brand-kits/new"), ["appLayout", "brandKitNew"]);
  const canvas = matchRoutes(appRoutes(), "/canvas/project-1");
  assert.deepEqual(canvas?.at(-1)?.params, { id: "project-1" });
});

test("review and invite routes require exactly one identifier segment", () => {
  for (const [path, id, params] of [
    ["/review/flow/project-1#token", "sharedFlow", { projectId: "project-1" }],
    ["/review/project/project-1?token=share", "review", { projectId: "project-1" }],
    ["/review/invite/invite-1", "reviewInvite", { token: "invite-1" }],
  ] as const) {
    const matches = matchRoutes(appRoutes(), path);
    assert.deepEqual(
      matches?.map(({ route }) => route.id),
      [id],
    );
    assert.deepEqual(matches?.at(-1)?.params, params);
  }
  for (const path of [
    "/review",
    "/review/project",
    "/review/project/project-1/extra",
    "/review/invite",
    "/review/invite/invite-1/extra",
  ]) {
    assert.deepEqual(matchedIds(path), ["notFound"], path);
  }
});

test("legacy redirects preserve base paths and arbitrary nested splats", () => {
  for (const [path, ids] of [
    ["/landing", ["landing"]],
    ["/welcome", ["welcome"]],
    ["/changelog", ["changelog"]],
    ["/image-tools", ["imageTools"]],
    ["/privacy", ["privacy"]],
    ["/terms", ["terms"]],
    ["/showcase/getting-started", ["gettingStarted"]],
    ["/settings?recharge=success", ["legacySettings"]],
    ["/canvas", ["legacyCanvasBase"]],
    ["/brand-setup", ["legacyBrandSetupBase"]],
    ["/u", ["legacyProfileBase"]],
    ["/projects/old/nested", ["appLayout", "legacyProjects"]],
    ["/canvas/old/nested", ["legacyCanvas"]],
    ["/brand-setup/old/nested", ["legacyBrandSetup"]],
    ["/explore/old/nested", ["legacyExplore"]],
    ["/u/old/nested", ["legacyProfile"]],
  ] as const) {
    assert.deepEqual(matchedIds(path), ids, path);
  }
});

test("development labs match only when enabled and never enter production hosting paths", () => {
  const developmentRoutes = APP_ROUTE_CONFIG.filter((route) => "developmentOnly" in route);
  assert.ok(developmentRoutes.length > 0);
  for (const { path, id } of developmentRoutes) {
    // Labs live under /dev so a product route can never be marked development-only by mistake.
    assert.ok(path.startsWith("/dev/"), path);
    assert.deepEqual(matchedIds(path), ["notFound"], path);
    assert.deepEqual(matchedIds(path, true), [id], path);
    assert.equal(productionAppRoutePaths().includes(path), false);
  }
});

test("production hosting derives every app path except labs and the terminal fallback", () => {
  const paths = productionAppRoutePaths();
  assert.deepEqual(paths, [
    "/landing",
    "/welcome",
    "/changelog",
    "/image-tools",
    "/privacy",
    "/terms",
    "/showcase/getting-started",
    "/oauth-callback",
    "/review/flow/:projectId",
    "/review/project/:projectId",
    "/review/invite/:token",
    "/login",
    "/register",
    "/u/:handle",
    "/explore/:slugOrId",
    "/app",
    "/app/tools",
    "/projects",
    "/brand-kits",
    "/brand-kits/new",
    "/brand-kits/:brandKitId",
    "/assets",
    "/moodboards",
    "/moodboards/:id",
    "/projects/*",
    "/explore",
    "/admin",
    "/flows",
    "/settings",
    "/canvas",
    "/brand-setup",
    "/u",
    "/canvas/*",
    "/brand-setup/*",
    "/explore/*",
    "/u/*",
    "/canvas/new",
    "/flows/new",
    "/flows/:id",
    "/brand-setup/:projectId",
    "/canvas/:id",
  ]);
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(paths.includes("*"), false);
  assert.equal(paths.includes(ROUTES.PRICING), false);
  for (const path of ["/pricing", "/home", "/unknown/path"]) {
    assert.deepEqual(matchedIds(path), ["notFound"], path);
  }
  // The navigation API also contains public pricing; all other paths must be rendered by App.
  for (const path of Object.values(ROUTES).filter((path) => path !== ROUTES.PRICING)) {
    assert.ok(paths.includes(path), path);
  }
});

test("only explore detail supports the background-location modal presentation", () => {
  const modalRoutes = appRoutes().filter((route) => route.modal);
  assert.deepEqual(
    modalRoutes.map(({ id }) => id),
    ["exploreDetail"],
  );
  assert.deepEqual(
    matchRoutes(modalRoutes, "/explore/work?asset=selected")?.map(({ route }) => route.id),
    ["exploreDetail"],
  );
  assert.equal(matchRoutes(modalRoutes, "/explore"), null);
  assert.equal(matchRoutes(modalRoutes, "/explore/work/extra"), null);
});

test("the node canvas template gallery is an app-layout route next to the static flow routes", () => {
  assert.equal(ROUTES.FLOW_SHOWCASES, "/flows");
  assert.deepEqual(matchedIds(ROUTES.FLOW_SHOWCASES), ["appLayout", "flowShowcases"]);
  assert.deepEqual(matchedIds("/flows/new"), ["canvasLayout", "flowNew"]);
  assert.deepEqual(matchedIds("/flows/project"), ["canvasLayout", "flow"]);
});

test("self-hosted builds drop Explore and public profile routes, hosted builds keep them", () => {
  for (const [path, hosted, selfHosted] of [
    ["/explore", ["appLayout", "explore"], ["notFound"]],
    ["/explore/work", ["exploreDetail"], ["notFound"]],
    ["/explore/old/nested", ["legacyExplore"], ["notFound"]],
    ["/u/creator", ["contentLayout", "profile"], ["notFound"]],
    ["/u/old/nested", ["legacyProfile"], ["notFound"]],
    ["/u", ["legacyProfileBase"], ["legacyProfileBase"]],
    ["/app", ["appLayout", "home"], ["appLayout", "home"]],
    ["/app/tools", ["appLayout", "tools"], ["appLayout", "tools"]],
    ["/flows", ["appLayout", "flowShowcases"], ["appLayout", "flowShowcases"]],
    ["/review/project/project-1", ["review"], ["review"]],
    ["/review/invite/invite-1", ["reviewInvite"], ["reviewInvite"]],
  ] as const) {
    for (const [selfHost, ids] of [
      [false, hosted],
      [true, selfHosted],
    ] as const) {
      assert.deepEqual(
        matchRoutes(appRoutes(false, selfHost), path)?.map(({ route }) => route.id),
        ids,
        `${path} selfHost=${selfHost}`,
      );
    }
  }
  assert.deepEqual(
    appRoutes(false, true).filter((route) => route.modal),
    [],
  );
});
