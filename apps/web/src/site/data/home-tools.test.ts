import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { browserImageToolPages } from "./browser-image-tools";
import { cartoonStylePages } from "./cartoon-style-pages";
import { beforeAfterRoute } from "./locales/before-after";
import { SOCIAL_IMAGE_ROUTE } from "./social-image-presets";
import { styleCollection } from "./style-collection";
import { TOOL_CATEGORIES } from "./tool-categories";
import { getDiscoveryTools, getHomeDiscoveryTools } from "./tool-discovery";
import { toolPages } from "./tools";

test("the directory preserves published tools while homepage choices stay curated", () => {
  const expected = new Set([
    ...toolPages.filter((page) => page.slug !== "photo-to-cartoon").map((page) => page.route),
    ...cartoonStylePages.map((page) => page.route),
    ...styleCollection.map((style) => style.route),
    ...browserImageToolPages.map((page) => page.route),
    "/nano-banana-2-1",
    "/sketch-to-image",
    "/seamless-texture-generator",
    "/normal-map-generator",
    beforeAfterRoute,
    SOCIAL_IMAGE_ROUTE,
    "/image-layer-separator",
    "/image-to-image",
    "/image-to-prompt",
    "/megastructure",
    "/ai-megastructure-video",
    "/megalophobia-pictures",
    "/santa-caught-on-camera",
    "/animate-old-photos",
    "/ai-christmas-video",
    "/angry-dance-filter",
    "/hotel-lobby-ai",
    "/gpt-image-2-6",
    "/liminal-ai-alternative",
    "/ai-love-story-video",
    "/ai-avatar-video",
    "/ai-image-models-for-fashion",
    "/ai-video-generator",
    "/ai-film-generator",
    "/ai-movie-trailer-generator",
  ]);
  for (const locale of MARKETING_LOCALES) {
    const cards = getDiscoveryTools(locale);
    assert.deepEqual(new Set(cards.map((card) => card.href)), expected);
    assert.equal(cards.length, expected.size);
    for (const card of cards) {
      assert.ok(card.label && card.body);
      const sources = [card.afterSrc, card.beforeSrc].filter((src): src is string => !!src);
      for (const src of sources) {
        assert.ok(
          marketingAssets[src] || existsSync(new URL(`../../../public${src}`, import.meta.url)),
          `Missing published asset: ${src}`,
        );
      }
    }
    for (const category of [undefined, ...TOOL_CATEGORIES]) {
      const featured = getHomeDiscoveryTools(locale, category);
      assert.equal(featured.length, 6);
      assert.equal(new Set(featured.map(({ href }) => href)).size, featured.length);
      assert.ok(featured.every((tool) => !category || tool.category === category));
    }
    const styleStrip = getHomeDiscoveryTools(locale, "style").map(({ href }) => href);
    assert.equal(styleStrip.length, 6);
    assert.ok(styleStrip.includes("/ai-age-filter"));
    assert.equal(styleStrip.includes("/image-dithering"), false);
    assert.ok(!cards.some(({ href }) => href === "/ai-thumbnail-generator"));
    assert.ok(!cards.some(({ href }) => href === "/photo-to-cartoon"));
    assert.ok(
      cards
        .filter(({ kind }) => kind === "local")
        .every(
          ({ href }) =>
            !["/ai-dreamcore-generator", "/ai-fauvism-generator", "/image-to-prompt"].includes(
              href,
            ),
        ),
    );
  }
});
