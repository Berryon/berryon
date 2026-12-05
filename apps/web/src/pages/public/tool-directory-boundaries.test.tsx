import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import ImageToolsPage from "./image-tools";
import StylesPage from "./styles";

test("free tools and photo styles keep their own content boundaries in every locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const renderMain = (path: string, page: typeof ImageToolsPage) => {
      const html = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          {
            initialEntries: [getLocalizedPath(path, locale)],
          },
          createElement(page),
        ),
      );
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
      assert.ok(main);
      assert.ok(main.includes(`href="${getLocalizedPath("/tools", locale)}"`));
      return main;
    };
    const free = renderMain("/image-tools", ImageToolsPage);
    for (const tool of designStyleCollection) {
      assert.equal(
        free.includes(`href="${getLocalizedPath(tool.route, locale)}"`),
        tool.kind === "local",
      );
    }
    const styles = renderMain("/styles", StylesPage);
    for (const route of [
      "/swiss-poster-maker",
      "/brutalist-poster-maker",
      "/ai-vintage-poster-maker",
    ]) {
      assert.ok(!styles.includes(`href="${getLocalizedPath(route, locale)}"`));
    }
    assert.ok(styles.includes(`href="${getLocalizedPath("/ai-dreamcore-generator", locale)}"`));
    assert.ok(styles.includes(`href="${getLocalizedPath("/ascii-art-generator", locale)}"`));
  }
});
