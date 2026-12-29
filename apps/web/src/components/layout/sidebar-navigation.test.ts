import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { buildSidebarNavGroups, isSidebarItemActive } from "./sidebar-navigation";

function navFor(user?: { id?: string }, selfHostMode = false) {
  return buildSidebarNavGroups({
    t: (key) => key,
    canUseVideo: canUseVideoWorkspace(user),
    selfHostMode,
  });
}

test("self-hosted navigation swaps Explore for the static example projects page", () => {
  const main = navFor({ id: "member" }, true).find((group) => group.id === "main");
  assert.deepEqual(
    main?.items.map(({ title, href, outsideRouter }) => [title, href, outsideRouter]),
    [
      ["sidebar.create", ROUTES.HOME, undefined],
      ["sidebar.examples", "/examples/", true],
    ],
  );
  const hrefs = navFor({ id: "member" }).flatMap((group) => group.items.map((item) => item.href));
  assert.equal(hrefs.includes("/examples/"), false);
});

test("the main sidebar contains only discovery, workspaces and library destinations", () => {
  assert.deepEqual(
    navFor({ id: "member" }).map(({ id, items }) => [id, items.map((item) => item.href)]),
    [
      ["main", [ROUTES.HOME, ROUTES.EXPLORE]],
      ["workspaces", [ROUTES.PROJECTS, ROUTES.FLOW_SHOWCASES]],
      ["library", [ROUTES.BRAND_KITS, ROUTES.ASSETS, ROUTES.MOODBOARDS, ROUTES.TOOLS]],
    ],
  );
});

test("pending profiles see only Design until Video is available", () => {
  for (const user of [{}, undefined]) {
    assert.deepEqual(
      navFor(user)
        .find((group) => group.id === "workspaces")
        ?.items.map((item) => item.href),
      [ROUTES.PROJECTS],
    );
  }
  const video = navFor({ id: "member" })
    .flatMap((group) => group.items)
    .find((item) => item.href === ROUTES.FLOW_SHOWCASES);
  assert.equal(video?.badge, "sidebar.betaLabel");
});

test("an item is active on its own page and its sub-pages; Home only on itself", () => {
  assert.equal(isSidebarItemActive(ROUTES.HOME, ROUTES.HOME), true);
  assert.equal(isSidebarItemActive(ROUTES.HOME, ROUTES.PROJECTS), false);
  assert.equal(isSidebarItemActive(ROUTES.PROJECTS, ROUTES.PROJECTS), true);
  assert.equal(isSidebarItemActive(ROUTES.BRAND_KITS, "/brand-kits/new"), true);
  assert.equal(isSidebarItemActive(ROUTES.FLOW_SHOWCASES, "/flowsx"), false);
});
