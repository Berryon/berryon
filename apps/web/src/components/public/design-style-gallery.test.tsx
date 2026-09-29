import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { DesignStyleGallery } from "./design-style-gallery";

test("style discovery links every sibling and the collection in all locales without self-links", () => {
  for (const locale of MARKETING_LOCALES) {
    for (const currentRoute of [undefined, ...designStyleCollection.map((style) => style.route)]) {
      const html = renderToStaticMarkup(
        createElement(DesignStyleGallery, { locale, currentRoute, source: "test" }),
      );
      assert.ok(html.includes(`href="${getLocalizedPath("/styles", locale)}"`));
      for (const style of designStyleCollection) {
        assert.equal(
          html.includes(`href="${getLocalizedPath(style.route, locale)}"`),
          style.route !== currentRoute,
          `${locale}: ${currentRoute ?? "collection"} -> ${style.route}`,
        );
      }
    }
  }
});
