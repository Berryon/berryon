import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import { styleCollection } from "../../../marketing/data/style-collection";
import { getToolCategory } from "../../../marketing/data/tool-categories";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { DesignStyleGallery } from "./design-style-gallery";

test("related styles return to their task category without unrelated or self links", () => {
  for (const locale of MARKETING_LOCALES) {
    for (const currentRoute of [undefined, ...designStyleCollection.map((style) => style.route)]) {
      const html = renderToStaticMarkup(
        createElement(DesignStyleGallery, { locale, currentRoute, source: "test" }),
      );
      const category = getToolCategory(currentRoute ?? "/styles");
      const collection = category === "design" ? "/tools?category=design" : "/styles";
      assert.ok(html.includes(`href="${getLocalizedPath(collection, locale)}"`));
      const related = styleCollection
        .filter(
          (style) => style.route !== currentRoute && getToolCategory(style.route) === category,
        )
        .slice(0, 5);
      for (const style of styleCollection) {
        assert.equal(
          html.includes(`href="${getLocalizedPath(style.route, locale)}"`),
          related.includes(style),
          `${locale}: ${currentRoute ?? "collection"} -> ${style.route}`,
        );
      }
    }
  }
});
