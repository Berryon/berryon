import assert from "node:assert/strict";
import test from "node:test";
import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import { deriveInitialParams } from "./floating-action-bar-utils";

test("deriveInitialParams restores Midjourney controls and fixed four outputs", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "midjourney-v8.1",
    aspectRatio: "4:5",
    imageSize: "2K",
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 2.2 },
  };
  const selection: SelectionState = {
    type: "single-image",
    shapeId: "shape-midjourney",
    image: {
      id: "asset-midjourney",
      src: "https://example.com/midjourney.png",
      meta,
    },
  };
  const params = deriveInitialParams(selection);

  assert.equal(params.currentModel.id, "midjourney-v8.1");
  assert.equal(params.numberOfImages, 4);
  assert.deepEqual(params.midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 2.2,
  });
});
