import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarketingModelName,
  getMarketingModelRoute,
} from "../components/marketing/marketing-model-routing";
import { BROWSER_IMAGE_TOOL_IDS } from "../data/browser-image-tool-types";
import {
  browserImageToolPages,
  BROWSER_IMAGE_TOOL_IDS as exportedBrowserImageToolIds,
} from "../data/browser-image-tools";
import { designStyleCollection } from "../data/design-style-collection";
import { newModelPageSlugs } from "../data/model-routes";
import { modelPages } from "../data/models";
import { getFooterNavigation, getMainNavigation } from "../data/navigation";
import { toolPages } from "../data/tools";
import { getLocalizedPath, MARKETING_LOCALES } from "./i18n";
import { getMarketingRoutePaths, STATIC_MARKETING_PATHS } from "./marketing-routes";

test("language initialization paths match all five content registries in their existing order", () => {
  assert.deepEqual(getMarketingRoutePaths(), [
    ...STATIC_MARKETING_PATHS,
    ...designStyleCollection.map((style) => style.route),
    ...newModelPageSlugs.map((slug) => `/${slug}`),
    ...browserImageToolPages.map((page) => page.route),
    ...toolPages.map((page) => page.route),
    ...modelPages.map((page) => page.route),
  ]);
});

test("lightweight browser tool IDs retain the original export and canonical tool paths", () => {
  assert.equal(exportedBrowserImageToolIds, BROWSER_IMAGE_TOOL_IDS);
  assert.deepEqual(
    BROWSER_IMAGE_TOOL_IDS.map((id) => `/${id}`),
    browserImageToolPages.map((page) => page.route),
  );
});

test("Muse deep links preserve the video generator preset and fall back to English outside zh-CN", () => {
  const name = getMarketingModelName("muse-video-2");
  assert.equal(name, "Meta Muse Video 2");
  const href = getMarketingModelRoute("muse-video-2");
  assert.equal(href, "/ai-video-generator?model=muse-video-2#model-generator");
  for (const locale of MARKETING_LOCALES) {
    const header = getMainNavigation(locale).flatMap((item) => item.groups ?? []);
    for (const groups of [header, getFooterNavigation(locale)]) {
      assert.ok(
        groups.some((group) =>
          group.links.some((link) => link.label === name && link.href === href),
        ),
      );
    }
    assert.equal(getLocalizedPath(href, locale), locale === "zh-CN" ? `/zh-CN${href}` : href);
  }
});
