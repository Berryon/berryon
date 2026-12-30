import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  getImageModelConfig,
  getVideoModelConfig,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "@repo/shared";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL } from "@/stores/ai-store-constants";
import {
  clampCanvasVideoAspectRatio,
  clampGifFrameCount,
  clampGifFrameDurationMs,
  clampImageParamsForModel,
  clampVideoInputModeForModel,
  clampVideoParamsForModel,
  createDefaultGenerationParams,
  createPendingGenerationDraft,
  fitGifDimensions,
  getAllowedVideoInputModes,
  getGenerationSettingsSummary,
  getGifFrameBudgetError,
  getGifRequestParams,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
  shouldAutoSubmitPendingGenerationDraft,
} from "./generation-params";

test("createDefaultGenerationParams mirrors the canvas default image model constraints", () => {
  const params = createDefaultGenerationParams();

  assert.equal(params.mediaMode, "image");
  assert.equal(params.currentModel.id, "nano-banana-3");
  assert.equal(params.currentVideoModel.id, "veo-3.1-fast-generate-preview");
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

test("clampImageParamsForModel keeps Midjourney on its fixed four-output contract", () => {
  const model = getImageModelConfig("midjourney-v8.2");
  const clamped = clampImageParamsForModel(model, {
    aspectRatio: "3:2",
    imageSize: "2K",
    numberOfImages: 1,
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.6 },
  });

  assert.equal(clamped.numberOfImages, 4);
  assert.deepEqual(clamped.midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 1.6,
  });
});

test("clampImageParamsForModel clears stale HD when the selected size is not HD", () => {
  const model = getImageModelConfig("midjourney-v8.2");
  const clamped = clampImageParamsForModel(model, {
    imageSize: "1K",
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.6 },
  });

  assert.deepEqual(clamped.midjourneyOptions, {
    hd: false,
    raw: true,
    referenceStrength: 1.6,
  });
});

test("getGenerationSettingsSummary describes image custom dimensions and count", () => {
  const params = {
    ...createDefaultGenerationParams(),
    currentModel: getImageModelConfig("gpt-image-2.6-flare"),
    width: 1536,
    height: 1024,
    numberOfImages: 2,
  };

  assert.equal(getGenerationSettingsSummary(params), "1536x1024 x2");
});

test("getGenerationSettingsSummary describes gpt-image-2 auto size and count", () => {
  const params = {
    ...createDefaultGenerationParams(),
    currentModel: getImageModelConfig("gpt-image-2.6-flare"),
    aspectRatio: "auto" as const,
    width: undefined,
    height: undefined,
    numberOfImages: 2,
  };

  assert.equal(getGenerationSettingsSummary(params), "Auto x2");
});

test("clampImageParamsForModel allows gpt-image-2 auto without dimensions", () => {
  const clamped = clampImageParamsForModel(DEFAULT_MODEL, {
    aspectRatio: "auto",
    width: undefined,
    height: undefined,
  });

  assert.equal(clamped.aspectRatio, "auto");
  assert.equal(clamped.width, undefined);
  assert.equal(clamped.height, undefined);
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

test("createPendingGenerationDraft snapshots nested Midjourney options", () => {
  const params = {
    ...createDefaultGenerationParams(),
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 2 },
  };
  const draft = createPendingGenerationDraft("campaign", params);

  params.midjourneyOptions.referenceStrength = 0.5;
  assert.deepEqual(draft.params.midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 2,
  });
});

test("createPendingGenerationDraft preserves optional creative recipe launch metadata", () => {
  const params = createDefaultGenerationParams();
  const draft = createPendingGenerationDraft("prompt", params, {
    recipe: {
      recipeId: "desk-setup-audit",
      inputKind: "image-required",
    },
  });

  assert.deepEqual(draft.recipe, {
    id: "desk-setup-audit",
    inputKind: "image-required",
  });
});

test("createPendingGenerationDraft preserves home-uploaded reference image URLs", () => {
  const params = createDefaultGenerationParams();
  const referenceImages = [
    "https://img.berryon.ai/assets/user/reference-1.png",
    "https://img.berryon.ai/assets/user/reference-2.png",
  ];
  const draft = createPendingGenerationDraft("prompt", params, { referenceImages });

  assert.deepEqual(draft.referenceImages, referenceImages);
});

test("shouldAutoSubmitPendingGenerationDraft submits text-ready home drafts", () => {
  const params = createDefaultGenerationParams();
  const referenceImages = ["https://img.berryon.ai/assets/user/reference.png"];

  assert.equal(
    shouldAutoSubmitPendingGenerationDraft(createPendingGenerationDraft("plain prompt", params)),
    true,
  );
  assert.equal(
    shouldAutoSubmitPendingGenerationDraft(
      createPendingGenerationDraft("upload prompt", params, {
        recipe: {
          recipeId: "desk-setup-audit",
          inputKind: "image-required",
        },
      }),
    ),
    false,
  );
  assert.equal(
    shouldAutoSubmitPendingGenerationDraft(
      createPendingGenerationDraft("upload prompt", params, {
        recipe: {
          recipeId: "desk-setup-audit",
          inputKind: "image-required",
        },
        referenceImages,
      }),
    ),
    true,
  );
  assert.equal(
    shouldAutoSubmitPendingGenerationDraft(
      createPendingGenerationDraft("research prompt", params, {
        recipe: {
          recipeId: "animal-infographic",
          inputKind: "research",
        },
      }),
    ),
    true,
  );
  assert.equal(
    shouldAutoSubmitPendingGenerationDraft(
      createPendingGenerationDraft("guided prompt", params, {
        recipe: {
          recipeId: "brand-system",
          inputKind: "guided",
        },
      }),
    ),
    true,
  );
});

test("Agent Skill drafts need a brief or reference for automatic submission", () => {
  for (const prompt of ["A sailboat at sunset", ""]) {
    for (const referenceImages of [
      [],
      ["https://example.com/one.png"],
      ["https://example.com/one.png", "https://example.com/two.png"],
    ]) {
      const draft = createPendingGenerationDraft(prompt, createDefaultGenerationParams(), {
        referenceImages,
      });
      draft.mode = "agent";
      draft.skill = { skillId: "photo-to-oil-painting", title: "Oil Painting" };
      assert.equal(
        shouldAutoSubmitPendingGenerationDraft(draft),
        Boolean(prompt || referenceImages.length),
      );
      assert.equal(shouldAutoSubmitPendingGenerationDraft({ ...draft, autoSubmit: false }), false);
    }
  }
});

test("getVideoRequestResolution returns selected resolution for any model that supports it", () => {
  assert.equal(
    getVideoRequestResolution(
      {
        id: "seedance-2.0",
        supportedResolutions: ["480p", "720p", "1080p"],
      } as never,
      "1080p",
    ),
    "1080p",
  );
});

test("getVideoRequestResolution omits unsupported or unavailable resolution", () => {
  assert.equal(
    getVideoRequestResolution(
      {
        id: "seedance-2.0-fast",
        supportedResolutions: ["480p", "720p"],
      } as never,
      "1080p",
    ),
    undefined,
  );
  assert.equal(
    getVideoRequestResolution(
      {
        id: "kling-v3-pro",
      } as never,
      "720p",
    ),
    undefined,
  );
});

test("getAllowedVideoInputModes exposes start/end only for capable models", () => {
  assert.deepEqual(
    getAllowedVideoInputModes({
      maxReferenceImages: 9,
      supportsStartEndFrames: true,
    } as never),
    ["first-frame", "start-end", "reference"],
  );
  assert.deepEqual(
    getAllowedVideoInputModes({
      maxReferenceImages: 9,
    } as never),
    ["first-frame", "reference"],
  );
  assert.deepEqual(getAllowedVideoInputModes({} as never), ["first-frame"]);
  assert.equal(getVideoInputReferenceLimit({ maxReferenceImages: 0 }, "first-frame"), 0);
});

test("clampVideoInputModeForModel falls back when switching away from start/end support", () => {
  assert.equal(
    clampVideoInputModeForModel(
      {
        maxReferenceImages: 9,
      } as never,
      "start-end",
    ),
    "first-frame",
  );
});

test("Nano Banana 2.1 clamps unsupported draft output count and size without changing defaults", () => {
  const clamped = clampImageParamsForModel(getImageModelConfig("nano-banana-2.1"), {
    aspectRatio: "3:4",
    imageSize: "0.5K",
    numberOfImages: 4,
    quality: "high",
  });
  assert.equal(clamped.aspectRatio, "3:4");
  assert.equal(clamped.imageSize, "1K");
  assert.equal(clamped.numberOfImages, 1);
  assert.equal(clamped.quality, undefined);
  assert.equal(createDefaultGenerationParams().currentModel.id, DEFAULT_MODEL.id);
});

test("clamps animated GIF settings to gif-capable models and text-to-image only", () => {
  const gifModel = getImageModelConfig("gpt-image-2.6-flare");
  const enabled = clampImageParamsForModel(gifModel, {
    animatedGif: true,
    aspectRatio: "1:1",
    gifFrameCount: 16,
    gifFrameDurationMs: 100,
    height: 1024,
    numberOfImages: 4,
    width: 1024,
  });

  assert.equal(enabled.animatedGif, true);
  assert.equal(enabled.numberOfImages, 1);
  assert.equal(enabled.gifFrameCount, 16);
  assert.equal(enabled.gifFrameDurationMs, 100);
  assert.equal((enabled.width ?? 0) % 16, 0);
  assert.equal((enabled.height ?? 0) % 16, 0);
  assert.ok((enabled.width ?? 0) * (enabled.height ?? 0) * 16 <= 8_294_400);

  assert.equal(
    clampImageParamsForModel(getImageModelConfig("gpt-image-2.5-flare"), {
      animatedGif: true,
    }).animatedGif,
    false,
  );
  assert.equal(
    clampImageParamsForModel(gifModel, { animatedGif: true, hasReferenceImages: true }).animatedGif,
    false,
  );
});

test("GIF request params are emitted only for supported text-to-image runs", () => {
  assert.deepEqual(
    getGifRequestParams({
      animatedGif: true,
      frameCount: 16,
      frameDurationMs: 100,
      hasReferenceImages: false,
      modelSupportsGif: true,
    }),
    { frameCount: 16, frameDurationMs: 100, outputFormat: "gif" },
  );
  for (const input of [
    { hasReferenceImages: true, modelSupportsGif: true },
    { hasReferenceImages: false, modelSupportsGif: false },
    { hasReferenceImages: false, modelSupportsGif: true, animatedGif: false },
  ]) {
    assert.deepEqual(
      getGifRequestParams({
        animatedGif: true,
        frameCount: 16,
        frameDurationMs: 100,
        ...input,
      }),
      {},
    );
  }
});

test("GIF frame and dimension helpers keep provider bounds", () => {
  assert.equal(clampGifFrameCount(0), 2);
  assert.equal(clampGifFrameCount(17), 16);
  assert.equal(clampGifFrameCount(999), 16);
  assert.equal(clampGifFrameCount(undefined), 16);
  assert.equal(clampGifFrameDurationMs(24), 20);
  assert.equal(clampGifFrameDurationMs(2001), 2000);
  assert.equal(clampGifFrameDurationMs(148), 150);
  assert.equal(clampGifFrameDurationMs(undefined), 100);

  const fitted = fitGifDimensions({ frameCount: 16, height: 1024, width: 1024 });
  assert.equal(fitted.width, fitted.height);
  assert.ok(fitted.width * fitted.height * 16 <= 8_294_400);
  assert.ok(fitted.width * fitted.height * 16 >= 655_360);
  for (const [width, height] of [
    [1344, 576],
    [576, 1344],
    [2048, 1152],
    [3840, 1280],
    [1280, 3840],
    [1500, 1000],
    [1024, 1024],
  ]) {
    for (let frameCount = 2; frameCount <= 16; frameCount++) {
      const size = fitGifDimensions({ frameCount, height, width });
      assert.equal(validateGifFrameDimensions(size.width, size.height), null);
      assert.equal(validateGifAnimationBudget({ ...size, frameCount }), null);
    }
  }
  assert.ok(
    getGifFrameBudgetError({ aspectRatio: "1:1", frameCount: 16, height: 1024, width: 1024 }),
  );
  assert.equal(
    getGifFrameBudgetError({ aspectRatio: "auto", frameCount: 16, height: 1024, width: 1024 }),
    null,
  );
  assert.equal(
    getGifFrameBudgetError({ aspectRatio: "1:1", frameCount: 16, height: 720, width: 720 }),
    null,
  );
});

test("settings summary shows the animated GIF frame count", () => {
  const params = {
    ...createDefaultGenerationParams(),
    currentModel: getImageModelConfig("gpt-image-2.6-flare"),
    animatedGif: true,
    gifFrameCount: 16,
    height: 720,
    width: 720,
  };

  assert.match(getGenerationSettingsSummary(params), /GIF 16f/);
});

test("clampImageParamsForModel clamps Nano Banana 3 8K to one image and preserves transparent background", () => {
  const nb3 = getImageModelConfig("nano-banana-3");
  const clamped = clampImageParamsForModel(nb3, {
    aspectRatio: "8:1",
    imageSize: "8K",
    numberOfImages: 4,
    background: "transparent",
  });
  assert.equal(clamped.aspectRatio, "8:1");
  assert.equal(clamped.imageSize, "8K");
  assert.equal(clamped.numberOfImages, 1);
  assert.equal(clamped.background, "transparent");
});

test("PixVerse keeps auto only while reference images are attached", () => {
  const model = getVideoModelConfig("pixverse-v7");
  const wish = { videoInputMode: "reference", videoAspectRatio: "auto" } as const;
  assert.equal(clampVideoParamsForModel(model, wish).videoAspectRatio, "16:9");
  assert.equal(
    clampVideoParamsForModel(model, { ...wish, referenceCount: 1 }).videoAspectRatio,
    "auto",
  );
  const direct = clampVideoParamsForModel(model, { videoAspectRatio: "auto", referenceCount: 1 });
  assert.equal(direct.videoInputMode, "reference");
  assert.equal(direct.videoAspectRatio, "auto");
  assert.equal(
    clampVideoParamsForModel(model, { ...wish, referenceCount: 0 }).videoAspectRatio,
    "16:9",
  );
  assert.equal(
    clampVideoParamsForModel(model, { ...wish, videoInputMode: "first-frame" }).videoAspectRatio,
    "16:9",
  );
  const input = { modelId: model.id, videoInputMode: "reference", aspectRatio: "auto" } as const;
  assert.equal(clampCanvasVideoAspectRatio({ ...input, referenceCount: 1 }), "auto");
  assert.equal(clampCanvasVideoAspectRatio({ ...input, referenceCount: 0 }), "16:9");
});
