import assert from "node:assert/strict";
import test from "node:test";
import { BROWSER_IMAGE_TOOL_IDS } from "../data/browser-image-tool-types";
import {
  browserImageToolPages,
  BROWSER_IMAGE_TOOL_IDS as exportedBrowserImageToolIds,
} from "../data/browser-image-tools";
import { designStyleCollection } from "../data/design-style-collection";
import { newModelPageSlugs } from "../data/model-routes";
import { modelPages } from "../data/models";
import { toolPages } from "../data/tools";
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
