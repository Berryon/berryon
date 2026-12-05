import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";
import { publicNoindexPaths, publicRouteEntries } from "../../public-routes";
import { getLocalizedPublicPath } from "../../src/lib/public-locale";
import { getLocalizedPath, MARKETING_LOCALES } from "../lib/i18n";
import { browserImageToolPages } from "./browser-image-tools";
import { designCollectionCopy, designStyleCollection } from "./design-style-collection";
import { modelPageRoutes } from "./model-routes";
import { getFooterNavigation, getMainNavigation } from "./navigation";
import { styleCollection } from "./style-collection";
import { getToolCategory, TOOL_CATEGORIES, toolCategoryCopy } from "./tool-categories";
import { toolPages } from "./tools";

test("published model introductions are discoverable, with one valid link per family", () => {
  for (const locale of MARKETING_LOCALES) {
    const modelMenu = getMainNavigation(locale)[1];
    assert.ok("groups" in modelMenu);
    assert.ok(modelMenu.groups);
    const links = modelMenu.groups.flatMap((group) => group.links);
    assert.equal(new Set(links.map((link) => link.href)).size, links.length);
    assert.ok(links.every((link) => typeof link.href === "string" && link.href.startsWith("/")));
    for (const model of [...IMAGE_MODEL_LIST, ...VIDEO_MODEL_LIST]) {
      const route = modelPageRoutes[model.id];
      if (!route) {
        assert.ok(!links.some((link) => link.label === model.name), model.id);
        continue;
      }
      assert.ok(route && route !== "/app", model.id);
      assert.ok(
        links.some((link) => link.href === route),
        model.id,
      );
      assert.ok(
        publicRouteEntries.some((entry) => `/${entry.path}` === route),
        route,
      );
    }
    assert.ok(links.some((link) => link.href === "/seedream-5-pro-layerize"));
    assert.ok(links.some((link) => link.href === "/bria-ad-delayer"));
    assert.ok(publicRouteEntries.some((entry) => entry.path === "bria-ad-delayer"));
  }
});

test("tools use the same three categories across localized menus and cover published routes", () => {
  const noindexRoutes = new Set(publicNoindexPaths);
  const publishedRoutes = new Set([
    "/styles",
    "/image-tools",
    "/image-to-prompt",
    "/seamless-texture-generator",
    "/normal-map-generator",
    "/sketch-to-image",
    "/social-media-image-resizer",
    "/before-after-image-maker",
    "/image-layer-separator",
    ...styleCollection.map((style) => style.route),
    ...browserImageToolPages.map((page) => page.route),
    ...toolPages.map((page) => page.route).filter((route) => !noindexRoutes.has(route)),
  ]);
  for (const locale of MARKETING_LOCALES) {
    const toolsMenu = getMainNavigation(locale)[2];
    assert.ok(toolsMenu && "groups" in toolsMenu);
    assert.ok(toolsMenu.groups);
    const footerGroups = getFooterNavigation(locale).slice(1, 4);
    const mainLinks = toolsMenu.groups.flatMap((group) => group.links);
    const footerLinks = footerGroups.flatMap((group) => group.links);
    assert.deepEqual(
      toolsMenu.groups.map((group) => group.title),
      TOOL_CATEGORIES.map((category) => toolCategoryCopy[locale][category]),
    );
    assert.deepEqual(
      footerGroups.map((group) => group.title),
      toolsMenu.groups.map((group) => group.title),
    );
    assert.equal(new Set(mainLinks.map((link) => link.href)).size, mainLinks.length);
    assert.equal(new Set(footerLinks.map((link) => link.href)).size, footerLinks.length);
    assert.equal(mainLinks[0]?.href, "/tools");
    assert.ok(getFooterNavigation(locale)[0]?.links.some((link) => link.href === "/tools"));
    assert.ok(publicRouteEntries.some((entry) => entry.path === "tools"));
    assert.equal(getLocalizedPublicPath("/tools", locale), getLocalizedPath("/tools", locale));
    for (const [category, group] of TOOL_CATEGORIES.map(
      (category, index) => [category, footerGroups[index]] as const,
    )) {
      assert.ok(group);
      for (const link of group.links) assert.equal(getToolCategory(link.href), category, link.href);
    }
    for (const route of publishedRoutes) {
      assert.equal(
        footerLinks.filter((link) => link.href === route).length,
        1,
        `${locale} ${route}`,
      );
      assert.ok(
        publicRouteEntries.some((entry) => `/${entry.path}` === route),
        route,
      );
      assert.equal(getLocalizedPublicPath(route, locale), getLocalizedPath(route, locale));
    }
    const styleGroup = toolsMenu.groups[1];
    const footerStyleGroup = footerGroups[1];
    assert.equal(styleGroup?.title, toolCategoryCopy[locale].style);
    assert.ok(styleGroup?.links.some((link) => link.href === "/ai-age-filter"));
    assert.ok(footerStyleGroup?.links.some((link) => link.href === "/ai-age-filter"));
    assert.equal(getToolCategory("/ai-age-filter"), "style");
    assert.ok(!mainLinks.some((link) => link.href === "/ai-thumbnail-generator"));
    assert.ok(!footerLinks.some((link) => link.href === "/ai-thumbnail-generator"));
    assert.ok(!mainLinks.some((link) => link.href === "/photo-to-cartoon"));
    assert.ok(!footerLinks.some((link) => link.href === "/photo-to-cartoon"));
    assert.equal(
      mainLinks.find((link) => link.href === "/styles")?.label,
      designCollectionCopy[locale].all,
    );
    for (const style of designStyleCollection) {
      assert.ok(footerLinks.some((link) => link.href === style.route));
    }
    for (const route of [
      "/remove-exif-metadata",
      "/favicon-generator",
      "/rotate-image",
      "/image-color-picker",
      "/split-image",
      "/sprite-sheet-maker",
    ]) {
      assert.ok(
        mainLinks.some((link) => link.href === route),
        `${locale} header ${route}`,
      );
    }
  }
});
