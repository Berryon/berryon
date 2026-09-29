import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getFooterNavigation, getMainNavigation } from "../../../marketing/data";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { PublicFooter } from "./public-footer";

test("public footer preserves every navigation group and localized legal links", () => {
  for (const locale of MARKETING_LOCALES) {
    const groups = getFooterNavigation(locale);
    const modelMenu = getMainNavigation(locale)[1];
    assert.ok("groups" in modelMenu);
    for (const modelGroup of modelMenu.groups) {
      assert.deepEqual(
        groups.find((group) => group.title === modelGroup.title),
        modelGroup,
      );
    }
    const utilities = groups.find((group) =>
      group.links.some((link) => link.href === "/image-tools"),
    );
    assert.ok(utilities?.links.some((link) => link.href === "/batch-image-cropper"));
    assert.ok(utilities?.links.some((link) => link.href === "/image-converter"));
    assert.ok(utilities?.links.some((link) => link.href === "/image-compressor"));
    assert.ok(utilities?.links.some((link) => link.href === "/normal-map-generator"));
    const aiTools = groups.find((group) =>
      group.links.some((link) => link.href === "/sketch-to-image"),
    );
    assert.ok(aiTools);
    assert.notEqual(aiTools, utilities);
    assert.ok(aiTools.links.some((link) => link.href === "/image-to-prompt"));
    assert.ok(aiTools.links.some((link) => link.href === "/ai-etching-generator"));
    assert.ok(aiTools.links.some((link) => link.href === "/ai-linocut-generator"));
    assert.ok(aiTools.links.some((link) => link.href === "/ai-silkscreen-generator"));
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
