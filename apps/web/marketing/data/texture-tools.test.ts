import assert from "node:assert/strict";
import test from "node:test";
import { publicPrerenderPaths, publicRouteEntries } from "../../public-routes";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { normalMapCopy, normalMapExamples } from "./locales/normal-map";
import { getFooterNavigation } from "./navigation";
import { getSeamlessTextureToolPage, seamlessTextureExamples } from "./seamless-texture-generator";

const routes = ["/seamless-texture-generator", "/normal-map-generator"] as const;

test("texture tools are routed, localized, prerendered, and backed by published examples", () => {
  for (const route of routes) {
    assert.ok(publicRouteEntries.some((entry) => `/${entry.path}` === route));
    for (const locale of MARKETING_LOCALES) {
      const path = locale === "en" ? route : `/${locale}${route}`;
      assert.ok(publicPrerenderPaths.includes(path));
    }
  }

  for (const locale of MARKETING_LOCALES) {
    const seamless = getSeamlessTextureToolPage(locale);
    assert.ok(seamless.title && seamless.description && seamless.seo.title);
    const normal = normalMapCopy[locale];
    assert.ok(normal.title && normal.description && normal.editorTitle && normal.privacy);
    const footerPaths = getFooterNavigation(locale).flatMap((group) =>
      group.links.map((link) => link.href),
    );
    assert.ok(footerPaths.includes("/seamless-texture-generator"));
    assert.ok(footerPaths.includes("/normal-map-generator"));
  }

  for (const example of [...seamlessTextureExamples, ...normalMapExamples]) {
    assert.ok(marketingAssets[example.src], example.src);
    if ("result" in example) assert.ok(marketingAssets[example.result], example.result);
  }
});
