import assert from "node:assert/strict";
import test from "node:test";
import { publicPrerenderPaths, publicRouteEntries } from "../../public-routes";
import { imageToPromptCopy, imageToPromptExamples } from "./image-to-prompt";

test("image-to-prompt is routed and prerendered in every public locale", () => {
  assert.ok(publicRouteEntries.some((entry) => entry.path === "image-to-prompt"));
  for (const path of [
    "/image-to-prompt",
    "/zh-CN/image-to-prompt",
    "/ja/image-to-prompt",
    "/ko/image-to-prompt",
  ]) {
    assert.ok(publicPrerenderPaths.includes(path));
  }
});

test("image-to-prompt keeps localized copy and fresh source/remix paths centralized", () => {
  assert.deepEqual(imageToPromptExamples, [
    {
      id: "product",
      source: "/image-to-prompt/product-source.webp",
      remix: "/image-to-prompt/product-remix.webp",
      width: 1200,
      height: 800,
    },
    {
      id: "fashion",
      source: "/image-to-prompt/fashion-source.webp",
      remix: "/image-to-prompt/fashion-remix.webp",
      width: 900,
      height: 1125,
    },
    {
      id: "poster",
      source: "/image-to-prompt/poster-source.webp",
      remix: "/image-to-prompt/poster-remix.webp",
      width: 900,
      height: 1125,
    },
  ]);
  for (const copy of Object.values(imageToPromptCopy)) {
    assert.ok(copy.title && copy.seoTitle && copy.prompt && copy.fields.subject);
    assert.equal(Object.keys(copy.exampleItems).length, imageToPromptExamples.length);
    assert.equal(copy.steps.length, 3);
    assert.equal(copy.faqs.length, 3);
  }
});
