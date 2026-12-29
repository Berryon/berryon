import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FIXED_OPERATION_MARKETING_TOOL_SLUGS,
  IMAGE_GENERATION_MARKETING_TOOL_SLUGS,
} from "@repo/shared";
import { resolveStudioOriginTitle, resolveStudioSourceName } from "./studio-source";

const NAMED_BY_MODEL = [
  "gpt-image-2",
  "gpt-image-2-5",
  "kling-image-4-0",
  "model-generator",
  "nano-banana-2",
  "nano-banana-3",
  "seedream-5-5",
  "seedream-5-lite",
  "seedream-5-pro",
];

describe("Studio source names", () => {
  it("names every tool, leaving only model pages to their model name", () => {
    const slugs = [
      ...IMAGE_GENERATION_MARKETING_TOOL_SLUGS,
      ...FIXED_OPERATION_MARKETING_TOOL_SLUGS,
    ];
    for (const locale of ["zh-CN", "en"] as const) {
      const unnamed = slugs.filter((slug) => !resolveStudioSourceName(slug, locale));
      assert.deepEqual(unnamed.sort(), NAMED_BY_MODEL, locale);
    }
  });

  it("falls back to a general title when the source is unknown", () => {
    assert.equal(resolveStudioSourceName(null, "en"), null);
    assert.equal(resolveStudioOriginTitle("retired-tool", "image_generate", "zh-CN"), "图片创作");
    assert.equal(resolveStudioOriginTitle(null, "video_generate", "en"), "Video Creation");
  });
});
