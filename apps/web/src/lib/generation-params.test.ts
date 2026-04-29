import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL } from "@/stores/ai-store-constants";
import {
  createDefaultGenerationParams,
  createPendingGenerationDraft,
  getGenerationSettingsSummary,
} from "./generation-params";

test("createDefaultGenerationParams mirrors the canvas default image model constraints", () => {
  const params = createDefaultGenerationParams();

  assert.equal(params.mediaMode, "image");
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.currentVideoModel.id, DEFAULT_VIDEO_MODEL.id);
  assert.equal(params.numberOfImages, 1);

  if (DEFAULT_MODEL.supportsQuality) {
    assert.equal(params.quality, "medium");
  }

  if (DEFAULT_MODEL.supportsCustomDimensions) {
    assert.equal(params.width, 1024);
    assert.equal(params.height, 1024);
  }
});

test("getGenerationSettingsSummary describes image custom dimensions and count", () => {
  const params = {
    ...createDefaultGenerationParams(),
    width: 1536,
    height: 1024,
    numberOfImages: 2,
  };

  assert.equal(getGenerationSettingsSummary(params), "1536x1024 x2");
});

test("getGenerationSettingsSummary describes video ratio and duration", () => {
  const params = {
    ...createDefaultGenerationParams(),
    mediaMode: "video" as const,
    videoAspectRatio: "16:9" as const,
    videoDuration: 5,
  };

  assert.equal(getGenerationSettingsSummary(params), "16:9 · 5s");
});

test("createPendingGenerationDraft trims prompt and snapshots params", () => {
  const params = createDefaultGenerationParams();
  const draft = createPendingGenerationDraft("  cinematic product launch  ", params);

  assert.equal(draft.prompt, "cinematic product launch");
  assert.notEqual(draft.params, params);
  assert.equal(draft.params.currentModel.id, params.currentModel.id);
});
