import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { cartoonStylePages } from "./cartoon-style-pages";
import { getHomeToolPreview } from "./home-tools";
import { beforeAfterRoute } from "./locales/before-after";
import { homeToolsCopy } from "./locales/home-tools";
import { styleCollection } from "./style-collection";
import { toolPages } from "./tools";

test("home tool cards cover published creative tools and the visual comparison maker", () => {
  const expected = new Set([
    ...toolPages.map((page) => page.route),
    ...cartoonStylePages.map((page) => page.route),
    ...styleCollection.map((style) => style.route),
    "/sketch-to-image",
    "/seamless-texture-generator",
    "/normal-map-generator",
    beforeAfterRoute,
  ]);
  for (const locale of MARKETING_LOCALES) {
    const cards = homeToolsCopy[locale].supportingTools;
    assert.deepEqual(new Set(cards.map((card) => card.href)), expected);
    assert.equal(cards.length, expected.size);
    for (const card of cards) {
      assert.ok(card.label && card.body);
      const preview = getHomeToolPreview(card.href);
      const sources = [preview.afterSrc];
      if ("beforeSrc" in preview && preview.beforeSrc) sources.push(preview.beforeSrc);
      for (const src of sources) {
        assert.ok(
          marketingAssets[src] || existsSync(new URL(`../../public${src}`, import.meta.url)),
          `Missing published asset: ${src}`,
        );
      }
    }
  }
});
