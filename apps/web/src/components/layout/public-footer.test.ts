import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getFooterNavigation, getMainNavigation } from "../../../marketing/data";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import {
  getToolCategory,
  TOOL_CATEGORIES,
  toolCategoryCopy,
} from "../../../marketing/data/tool-categories";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

test("public footer preserves every navigation group and localized legal links", () => {
  for (const locale of MARKETING_LOCALES) {
    const groups = getFooterNavigation(locale);
    const modelMenu = getMainNavigation(locale)[1];
    assert.ok("groups" in modelMenu);
    assert.ok(modelMenu.groups);
    for (const modelGroup of modelMenu.groups) {
      assert.deepEqual(
        groups.find((group) => group.title === modelGroup.title),
        modelGroup,
      );
    }
    const toolGroups = groups.slice(1, 4);
    assert.deepEqual(
      toolGroups.map((group) => group.title),
      TOOL_CATEGORIES.map((category) => toolCategoryCopy[locale][category]),
    );
    for (const [index, group] of toolGroups.entries()) {
      for (const link of group.links)
        assert.equal(getToolCategory(link.href), TOOL_CATEGORIES[index]);
    }
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [getLocalizedPath("/", locale)] },
        createElement(PublicFooter),
      ),
    );
    assert.equal((html.match(/<section/g) ?? []).length, getFooterNavigation(locale).length);
    assert.ok(html.includes(`href="${getLocalizedPath("/privacy", locale)}"`));
    assert.ok(html.includes(`href="${getLocalizedPath("/terms", locale)}"`));
    for (const style of designStyleCollection) {
      assert.ok(html.includes(`href="${getLocalizedPath(style.route, locale)}"`));
    }
    assert.ok(html.includes('href="/app"'));
    assert.ok(!html.includes("https://app.berryon.art"));
  }
});

test("tools language switch has the same initial value with or without a query", () => {
  const renderHeader = (path: string) =>
    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [path] },
        createElement(PublicHeader, { locale: "zh-CN" }),
      ),
    );
  const value = (html: string) => html.match(/data-value="([^"]+)"/)?.[1];
  assert.equal(value(renderHeader("/zh-CN/tools")), "/zh-CN/tools");
  assert.equal(value(renderHeader("/zh-CN/tools?category=design")), "/zh-CN/tools");
});
