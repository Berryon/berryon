import assert from "node:assert/strict";
import test from "node:test";
import { House } from "@phosphor-icons/react";
import { ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import {
  buildSidebarNavGroups,
  isSidebarItemActive,
  SELF_HOST_RELEASES_PATH,
  type SidebarLabelKey,
} from "./sidebar-navigation";

const FEATURE_GUIDE = "/zh-CN/guides/canvas?guide_source=sidebar";
const CHANGELOG = "https://berryon.example/changelog";

function navFor(user: { id?: string; isAdmin?: boolean } | undefined, selfHostMode = false) {
  const groups = buildSidebarNavGroups({
    t: (key: SidebarLabelKey) => key,
    canUseVideo: canUseVideoWorkspace(user),
    isAdmin: user?.isAdmin,
    selfHostMode,
    featureGuideUrl: FEATURE_GUIDE,
    marketingChangelogUrl: CHANGELOG,
  });
  return groups.map(({ id, title, items }) => ({
    id,
    title,
    items: items.map((item) => item.title),
  }));
}

test("pending profiles see Design alone under Create", () => {
  for (const user of [{ isAdmin: false }, {}, undefined]) {
    assert.deepEqual(navFor(user), [
      { id: "main", title: undefined, items: ["sidebar.home"] },
      { id: "create", title: "sidebar.groups.create", items: ["sidebar.design"] },
      {
        id: "library",
        title: "sidebar.groups.library",
        items: ["sidebar.brandKits", "sidebar.assets", "sidebar.moodboards"],
      },
      {
        id: "more",
        title: undefined,
        items: ["sidebar.explore", "sidebar.featureGuide", "sidebar.changelog"],
      },
    ]);
  }
});

test("signed-in users see Video without the admin console on Cloud and self-host", () => {
  for (const selfHost of [false, true]) {
    const groups = navFor({ id: "user", isAdmin: false }, selfHost);
    assert.deepEqual(groups.find(({ id }) => id === "create")?.items, [
      "sidebar.design",
      "sidebar.video",
    ]);
    assert.equal(groups.flatMap(({ items }) => items).includes("header.admin"), false);
  }
});

test("admins get Design and Video (Beta) under Create, and keep the admin console", () => {
  const groups = buildSidebarNavGroups({
    t: (key: SidebarLabelKey) => key,
    canUseVideo: canUseVideoWorkspace({ id: "admin" }),
    isAdmin: true,
    selfHostMode: false,
    featureGuideUrl: FEATURE_GUIDE,
    marketingChangelogUrl: CHANGELOG,
  });
  const create = groups.find((group) => group.id === "create");
  assert.deepEqual(
    create?.items.map(({ title, href, badge }) => ({ title, href, badge })),
    [
      { title: "sidebar.design", href: ROUTES.PROJECTS, badge: undefined },
      { title: "sidebar.video", href: ROUTES.FLOW_SHOWCASES, badge: "sidebar.betaLabel" },
    ],
  );
  assert.deepEqual(navFor({ id: "admin", isAdmin: true }).at(-1)?.items, [
    "sidebar.explore",
    "sidebar.featureGuide",
    "sidebar.changelog",
    "header.admin",
  ]);
});

test("the old Projects and Node canvas entries are gone for every role", () => {
  for (const user of [
    { id: "admin", isAdmin: true },
    { id: "user", isAdmin: false },
  ]) {
    const groups = buildSidebarNavGroups({
      t: (key: SidebarLabelKey) => key,
      canUseVideo: canUseVideoWorkspace(user),
      isAdmin: user.isAdmin,
      selfHostMode: false,
      featureGuideUrl: FEATURE_GUIDE,
      marketingChangelogUrl: CHANGELOG,
    });
    const hrefs = groups.flatMap((group) => group.items.map((item) => item.href));
    // `/projects` now means Design; it appears once, as the Design entry.
    assert.equal(hrefs.filter((href) => href === ROUTES.PROJECTS).length, 1);
    assert.equal(hrefs.filter((href) => href === ROUTES.FLOW_SHOWCASES).length, 1);
  }
});

test("self-host hides the feature guide and links the changelog to the local releases page", () => {
  const groups = buildSidebarNavGroups({
    t: (key: SidebarLabelKey) => key,
    canUseVideo: false,
    selfHostMode: true,
    featureGuideUrl: FEATURE_GUIDE,
    marketingChangelogUrl: CHANGELOG,
  });
  const more = groups.find((group) => group.id === "more")?.items ?? [];
  assert.deepEqual(
    more.map(({ title, href, external }) => ({ title, href, external })),
    [
      { title: "sidebar.explore", href: ROUTES.EXPLORE, external: undefined },
      { title: "sidebar.changelog", href: SELF_HOST_RELEASES_PATH, external: false },
    ],
  );

  const hosted = buildSidebarNavGroups({
    t: (key: SidebarLabelKey) => key,
    canUseVideo: false,
    selfHostMode: false,
    featureGuideUrl: FEATURE_GUIDE,
    marketingChangelogUrl: CHANGELOG,
  });
  const hostedMore = hosted.find((group) => group.id === "more")?.items ?? [];
  assert.deepEqual(
    hostedMore.map(({ href, external }) => ({ href, external })),
    [
      { href: ROUTES.EXPLORE, external: undefined },
      { href: FEATURE_GUIDE, external: true },
      { href: CHANGELOG, external: true },
    ],
  );
});

test("an item is active on its own page and its sub-pages; Home only on itself", () => {
  const item = (href: string, external?: boolean) => ({ title: href, href, icon: House, external });
  assert.equal(isSidebarItemActive(item(ROUTES.HOME), ROUTES.HOME), true);
  assert.equal(isSidebarItemActive(item(ROUTES.HOME), ROUTES.PROJECTS), false);
  assert.equal(isSidebarItemActive(item(ROUTES.PROJECTS), ROUTES.PROJECTS), true);
  assert.equal(isSidebarItemActive(item(ROUTES.BRAND_KITS), "/brand-kits/new"), true);
  assert.equal(isSidebarItemActive(item(ROUTES.FLOW_SHOWCASES), "/flowsx"), false);
  assert.equal(isSidebarItemActive(item(CHANGELOG, true), CHANGELOG), false);
});
