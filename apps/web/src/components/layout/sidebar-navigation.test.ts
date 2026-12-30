import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { buildSidebarNavGroups, isSidebarItemActive } from "./sidebar-navigation";

function navFor(user?: { id?: string }, selfHostMode = false, studioHref?: string) {
  return buildSidebarNavGroups({
    t: (key) => key,
    canUseVideo: canUseVideoWorkspace(user),
    selfHostMode,
    studioHref,
  });
}

test("self-hosted navigation adds the static example projects page", () => {
  const main = navFor({ id: "member" }, true).find((group) => group.id === "main");
  assert.deepEqual(
    main?.items.map(({ title, href, outsideRouter }) => [title, href, outsideRouter]),
    [
      ["sidebar.studio", ROUTES.HOME, undefined],
      ["sidebar.examples", "/examples/", true],
    ],
  );
  const hrefs = navFor({ id: "member" }).flatMap((group) => group.items.map((item) => item.href));
  assert.equal(hrefs.includes("/examples/"), false);
});

test("a deployment with its own home gets Home and Studio entries, and no Tools", () => {
  assert.deepEqual(
    navFor({ id: "member" }, false, "/app/studio").map(({ id, items }) => [
      id,
      items.map((item) => item.href),
    ]),
    [
      ["main", [ROUTES.HOME, "/app/studio"]],
      ["canvases", [ROUTES.PROJECTS, ROUTES.FLOW_SHOWCASES]],
      ["library", [ROUTES.ASSETS, ROUTES.BRAND_KITS, ROUTES.MOODBOARDS]],
    ],
  );
  const library = navFor({ id: "member" }).find((group) => group.id === "library");
  assert.equal(library?.items.at(-1)?.href, ROUTES.TOOLS);
});

test("only the canvases carry a heading and coloured artwork", () => {
  const groups = navFor({ id: "member" }, true);
  assert.deepEqual(
    groups.map((group) => group.title),
    [undefined, "sidebar.canvases", undefined],
  );
  assert.deepEqual(
    groups
      .flatMap((group) => group.items)
      .filter((item) => typeof item.icon === "string")
      .map((item) => [item.id, item.icon]),
    [
      ["design-canvas", "design"],
      ["video-flow", "video"],
    ],
  );
});

test("pending profiles see only Design until Video is available", () => {
  for (const user of [{}, undefined]) {
    assert.deepEqual(
      navFor(user)
        .find((group) => group.id === "canvases")
        ?.items.map((item) => item.href),
      [ROUTES.PROJECTS],
    );
  }
});

test("an item is active on its own page and its sub-pages; Home only on itself", () => {
  assert.equal(isSidebarItemActive(ROUTES.HOME, ROUTES.HOME), true);
  assert.equal(isSidebarItemActive(ROUTES.HOME, ROUTES.PROJECTS), false);
  assert.equal(isSidebarItemActive(ROUTES.PROJECTS, ROUTES.PROJECTS), true);
  assert.equal(isSidebarItemActive(ROUTES.BRAND_KITS, "/brand-kits/new"), true);
  assert.equal(isSidebarItemActive(ROUTES.FLOW_SHOWCASES, "/flowsx"), false);
});
