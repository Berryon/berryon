import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertHappyWanGeneration,
  assertMagi2Generation,
  assertMuseVideo2Generation,
  IMAGE_MODEL_LIST,
  IMAGE_MODEL_REGISTRY,
  klingLongImageRequestIssue,
  marketingVideoGenerateSchema,
  nanoBanana3RequestIssue,
  resolvePublicImageMaxReferenceImages,
  VIDEO_MODEL_LIST,
  VIDEO_MODEL_REGISTRY,
} from "@repo/shared";
import {
  buildStudioImagePayload,
  buildStudioVideoPayload,
  clipsFitStudioModelBudget,
  computeEffectivePromptLimit,
  countStudioVideoPayloadRefs,
  createStudioSubmissionTracker,
  DEFAULT_LONG_IMAGE_OPTIONS,
  DEFAULT_MIDJOURNEY_OPTIONS,
  formatStudioUsd,
  getStudioDefaults,
  getStudioImageModel,
  getStudioVideoModel,
  IMAGE_MODEL_META,
  listStudioImageModels,
  listStudioVideoModels,
  quoteStudioImageMicroUsd,
  quoteStudioModelMinMicroUsd,
  quoteStudioVideoMicroUsd,
  readStudioQuoteChangedError,
  resolveDefaultVideoComposerMode,
  resolveMaxImageCount,
  resolveNormalizedStudioComposition,
  resolveStudioDateBucket,
  resolveStudioImageMaxReferenceImages,
  resolveStudioModelFullName,
  resolveStudioVideoRatios,
  STUDIO_IMAGE_MODELS,
  STUDIO_VIDEO_MODELS,
  sanitizeMidjourneyOptions,
  usesFrameDrivenVideoAspectRatio,
  VIDEO_MODEL_META,
} from "./studio-models";

const SAMPLE_IMAGE_1 = "https://img.berryon.ai/users/demo/marketing-tools/uploads/p1.webp";
const SAMPLE_IMAGE_2 = "https://img.berryon.ai/users/demo/marketing-tools/uploads/p2.webp";
const SAMPLE_VIDEO = "https://img.berryon.ai/users/demo/marketing-tools/uploads/clip.mp4";
const SAMPLE_AUDIO = "https://img.berryon.ai/users/demo/marketing-tools/uploads/voice.mp3";

describe("studio-models full registry", () => {
  it("keeps PixVerse single references distinct from frame-driven generation", () => {
    const model = getStudioVideoModel("pixverse-v7");
    assert.equal(STUDIO_VIDEO_MODELS[0].id, "muse-video-2");
    assert.equal(model.order, VIDEO_MODEL_META["happywan-prime"].order + 1);
    assert.equal(
      new Set(STUDIO_VIDEO_MODELS.map((item) => item.order)).size,
      STUDIO_VIDEO_MODELS.length,
    );
    assert.deepEqual(
      [model.defaultDuration, model.defaultResolution, model.defaultRatio],
      [5, "720p", "9:16"],
    );
    assert.equal(model.maxReferenceImages, 30);
    assert.equal(model.supportsStartEndFrames, false);
    assert.equal(usesFrameDrivenVideoAspectRatio(model, "frames", true), true);
    assert.equal(usesFrameDrivenVideoAspectRatio(model, "frames", false), false);
    assert.equal(
      resolveStudioVideoRatios(model, "reference", false, false).includes("auto"),
      false,
    );
    assert.equal(resolveStudioVideoRatios(model, "frames", true, true).includes("auto"), false);
    assert.equal(resolveStudioVideoRatios(model, "reference", false, true).includes("auto"), true);
    const input = {
      model,
      composerMode: "reference",
      prompt: "A wave",
      duration: 5,
      aspectRatio: "auto",
      generateAudio: true,
      referenceImageUrls: [SAMPLE_IMAGE_1],
      referenceVideos: [],
      referenceAudios: [],
    } as const;
    const ref = buildStudioVideoPayload(input);
    assert.equal(ref.videoInputMode, "reference");
    assert.equal(ref.aspectRatio, "auto");
    assert.deepEqual(ref.referenceImages, [SAMPLE_IMAGE_1]);
    assert.equal(ref.startImage, undefined);
    assert.ok(marketingVideoGenerateSchema.safeParse(ref).success);
    assert.equal(buildStudioVideoPayload({ ...input, referenceImageUrls: [] }).aspectRatio, "9:16");
    const frame = buildStudioVideoPayload({
      ...input,
      composerMode: "frames",
      startImageUrl: SAMPLE_IMAGE_1,
      endImageUrl: SAMPLE_IMAGE_2,
    });
    assert.equal(frame.videoInputMode, "first-frame");
    assert.equal(frame.endImage, undefined);
    assert.equal(frame.referenceImages, undefined);
  });

  it("keeps historical names for retired models while omitting them from the picker", () => {
    for (const model of [
      IMAGE_MODEL_REGISTRY["gpt-image-1.5"],
      VIDEO_MODEL_REGISTRY["seedance-v1.5-pro"],
    ]) {
      assert.equal(resolveStudioModelFullName(model.id), model.name);
      assert.ok(
        ![...STUDIO_IMAGE_MODELS, ...STUDIO_VIDEO_MODELS].some((option) => option.id === model.id),
      );
    }
  });

  it("matches shared selectable models exactly by ID and filters paused models", () => {
    assert.deepEqual(
      STUDIO_IMAGE_MODELS.map((m) => m.id).sort(),
      IMAGE_MODEL_LIST.map((m) => m.id).sort(),
    );
    assert.deepEqual(
      STUDIO_VIDEO_MODELS.map((m) => m.id).sort(),
      VIDEO_MODEL_LIST.map((m) => m.id).sort(),
    );

    const pausedTariffs = {
      schemaVersion: 1 as const,
      revision: "rev-test",
      updatedAt: new Date().toISOString(),
      markupRate: 0.2,
      profiles: {},
      pausedModels: ["nano-banana-3", "happywan"],
    };
    const filteredImages = listStudioImageModels(pausedTariffs);
    const filteredVideos = listStudioVideoModels(pausedTariffs);
    assert.equal(
      filteredImages.some((m) => m.id === "nano-banana-3"),
      false,
    );
    assert.equal(
      filteredVideos.some((m) => m.id === "happywan"),
      false,
    );
  });

  it("requires a complete Studio entry for every registered model", () => {
    for (const [registry, entries] of [
      [VIDEO_MODEL_REGISTRY, VIDEO_MODEL_META],
      [IMAGE_MODEL_REGISTRY, IMAGE_MODEL_META],
    ] as const) {
      const ids = Object.keys(registry);
      assert.deepEqual(
        ids.filter((id) => !Object.hasOwn(entries, id)),
        [],
        "add the missing models to studio-models.ts",
      );
      assert.deepEqual(Object.keys(entries).sort(), [...ids].sort());
      const orders = Object.values(entries).map((entry) => entry.order);
      assert.equal(new Set(orders).size, orders.length, "each Studio order must be unique");
      for (const [id, entry] of Object.entries(entries)) {
        assert.ok(entry.shortName.trim(), `${id} shortName`);
        for (const locale of ["en", "zh-CN"] as const) {
          assert.ok(entry.badge[locale].trim(), `${id} badge ${locale}`);
          assert.ok(entry.tagline[locale].trim(), `${id} tagline ${locale}`);
        }
      }
    }
  });

  it("uses only Studio defaults that the model supports", () => {
    const check = (id: string, field: string, value: unknown, supported: readonly unknown[]) => {
      if (value !== undefined) assert.ok(supported.includes(value), `${id} ${field}: ${value}`);
    };
    for (const model of STUDIO_VIDEO_MODELS) {
      const entry = VIDEO_MODEL_META[model.id];
      check(model.id, "defaultDuration", entry.defaultDuration, model.durations);
      check(model.id, "defaultResolution", entry.defaultResolution, model.resolutions);
      check(model.id, "defaultRatio", entry.defaultRatio, model.ratios);
    }
    for (const model of STUDIO_IMAGE_MODELS) {
      const entry = IMAGE_MODEL_META[model.id];
      check(model.id, "defaultSize", entry.defaultSize, model.sizes);
      check(model.id, "defaultRatio", entry.defaultRatio, model.ratios);
      check(model.id, "defaultQuality", entry.defaultQuality, model.qualities);
    }
  });

  it("offers exactly as many video reference images as the API accepts", () => {
    for (const model of STUDIO_VIDEO_MODELS.filter((item) => item.maxReferenceImages > 0)) {
      const images = Array.from(
        { length: model.maxReferenceImages + 1 },
        (_, index) => `${SAMPLE_IMAGE_1}?ref=${index}`,
      );
      const payload = buildStudioVideoPayload({
        model,
        composerMode: "reference",
        prompt: "Reference subject motion scene",
        aspectRatio: model.defaultRatio,
        duration: model.defaultDuration,
        resolution: model.defaultResolution,
        generateAudio: true,
        referenceImageUrls: images.slice(0, -1),
        referenceVideos: [],
        referenceAudios: [],
      });
      assert.equal(payload.referenceImages?.length, model.maxReferenceImages, model.id);
      assert.ok(marketingVideoGenerateSchema.safeParse(payload).success, `${model.id} at limit`);
      const over = { ...payload, referenceImages: images };
      assert.equal(marketingVideoGenerateSchema.safeParse(over).success, false, `${model.id} over`);
    }
  });

  it("enforces endpoint-accurate image reference limits across all 26 image models", () => {
    for (const model of STUDIO_IMAGE_MODELS) {
      if (model.id === "kling-v4-long-image") {
        assert.equal(resolveStudioImageMaxReferenceImages(model, "ecommerce"), 3);
        assert.equal(resolveStudioImageMaxReferenceImages(model, "webpage"), 2);
      } else {
        const limit = resolvePublicImageMaxReferenceImages(model.config);
        assert.equal(resolveStudioImageMaxReferenceImages(model), limit, model.id);
        assert.equal(
          limit,
          model.id === "nano-banana-3"
            ? 14
            : ["muse-image-2", "flux-3.1-image", "flux-3.1-image-fast"].includes(model.id)
              ? 10
              : 1,
          model.id,
        );
      }
    }
  });

  it("builds schema-valid and model-validator-valid payloads across ALL video models and modes", () => {
    for (const model of STUDIO_VIDEO_MODELS) {
      const sampleDurations = Array.from(
        new Set([
          model.durations[0],
          model.defaultDuration,
          model.durations[model.durations.length - 1],
        ]),
      );
      const sampleResolutions = model.resolutions.length > 0 ? model.resolutions : [undefined];

      for (const duration of sampleDurations) {
        for (const resolution of sampleResolutions) {
          const textPayload = buildStudioVideoPayload({
            model,
            composerMode: "reference",
            prompt: "Morning sunlight across a studio product",
            aspectRatio: model.defaultRatio,
            duration,
            resolution,
            generateAudio: true,
            referenceImageUrls: [],
            referenceVideos: [],
            referenceAudios: [],
          });
          const textParsed = marketingVideoGenerateSchema.safeParse(textPayload);
          assert.ok(
            textParsed.success,
            `Text payload failed for ${model.id} ${duration}s ${String(resolution)}: ${
              textParsed.success ? "" : JSON.stringify(textParsed.error.issues)
            }`,
          );
          if (!model.supportsAudioToggle) {
            assert.equal("generateAudio" in textPayload, false);
          }

          if (model.supportsFramesMode) {
            const framesPayload = buildStudioVideoPayload({
              model,
              composerMode: "frames",
              prompt: "Smooth camera push in from first to last frame",
              aspectRatio: model.defaultRatio,
              duration,
              resolution,
              generateAudio: true,
              startImageUrl: SAMPLE_IMAGE_1,
              endImageUrl: model.supportsStartEndFrames ? SAMPLE_IMAGE_2 : undefined,
              referenceImageUrls: [SAMPLE_IMAGE_1],
              referenceVideos: [{ url: SAMPLE_VIDEO, durationSeconds: 6.25 }],
              referenceAudios: [{ url: SAMPLE_AUDIO, durationSeconds: 5 }],
            });
            const framesParsed = marketingVideoGenerateSchema.safeParse(framesPayload);
            assert.ok(framesParsed.success, `Frames payload failed for ${model.id}`);
            assert.equal(framesPayload.referenceImages, undefined);
            assert.equal(framesPayload.referenceVideos, undefined);
            assert.equal(framesPayload.referenceAudios, undefined);
            if (model.id === "muse-video-2") assertMuseVideo2Generation(framesPayload);
            if (model.id === "magi-2") assertMagi2Generation(framesPayload);
            if (model.id === "happywan" || model.id === "happywan-prime") {
              assertHappyWanGeneration(framesPayload);
            }
          }

          if (model.supportsReferenceMode) {
            const refPayload = buildStudioVideoPayload({
              model,
              composerMode: "reference",
              prompt: "Reference subject motion scene",
              aspectRatio: model.defaultRatio,
              duration,
              resolution,
              generateAudio: true,
              startImageUrl: SAMPLE_IMAGE_1,
              endImageUrl: SAMPLE_IMAGE_2,
              referenceImageUrls: model.maxReferenceImages > 0 ? [SAMPLE_IMAGE_1] : [],
              referenceVideos:
                model.maxReferenceVideos > 0
                  ? [
                      {
                        url: SAMPLE_VIDEO,
                        durationSeconds: Math.max(model.minReferenceClipSeconds, 6.25),
                      },
                    ]
                  : [],
              referenceAudios:
                model.maxReferenceAudios > 0 ? [{ url: SAMPLE_AUDIO, durationSeconds: 5 }] : [],
            });
            const refParsed = marketingVideoGenerateSchema.safeParse(refPayload);
            assert.ok(refParsed.success, `Reference payload failed for ${model.id}`);
            assert.equal(refPayload.startImage, undefined);
            assert.equal(refPayload.endImage, undefined);
            if (model.id === "muse-video-2") assertMuseVideo2Generation(refPayload);
            if (model.id === "magi-2") assertMagi2Generation(refPayload);
            if (model.id === "happywan" || model.id === "happywan-prime") {
              assertHappyWanGeneration(refPayload);
            }
          }
        }
      }
    }
  });

  it("prevents hidden reference leaks in empty frames mode and blocks end-only frames", () => {
    const muse = getStudioVideoModel("muse-video-2");
    const happywan = getStudioVideoModel("happywan");
    const nano = getStudioImageModel("nano-banana-3");

    const emptyFrames = resolveNormalizedStudioComposition({
      kind: "video",
      prompt: "Studio sunlight shot",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: muse,
      videoComposerMode: "frames",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [{ url: SAMPLE_VIDEO, durationSeconds: 6.25 }],
      referenceAudioUrls: [],
      imageModel: nano,
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [SAMPLE_IMAGE_1],
      billingEnabled: true,
    });
    assert.equal(emptyFrames.blockingIssue, null);
    assert.equal(emptyFrames.videoPayload?.videoInputMode, undefined);
    assert.equal(emptyFrames.videoPayload?.referenceVideos, undefined);
    assert.equal(emptyFrames.videoPayload?.referenceImages, undefined);
    assert.equal(emptyFrames.quoteMicroUsd, 144_000);

    const endOnly = resolveNormalizedStudioComposition({
      kind: "video",
      prompt: "Transition shot",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: happywan,
      videoComposerMode: "frames",
      videoAspectRatio: "9:16",
      videoDuration: 5,
      videoResolution: "480p",
      videoAudio: true,
      endImageUrl: SAMPLE_IMAGE_2,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: nano,
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(endOnly.blockingIssue);

    assert.equal(
      usesFrameDrivenVideoAspectRatio(getStudioVideoModel("kling-v4.5-preview"), "frames", true),
      true,
    );
    assert.equal(
      usesFrameDrivenVideoAspectRatio(getStudioVideoModel("seedance-2.6"), "frames", true),
      true,
    );
    assert.equal(
      usesFrameDrivenVideoAspectRatio(getStudioVideoModel("seedance-2.6-flash"), "frames", true),
      true,
    );
    assert.equal(usesFrameDrivenVideoAspectRatio(happywan, "frames", true), false);
  });

  it("enforces separate video/audio clip budgets and fractional duration parity", () => {
    const muse = getStudioVideoModel("muse-video-2");
    const magi = getStudioVideoModel("magi-2");
    const happywan = getStudioVideoModel("happywan");

    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 30 }], muse, "video").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 5 }], muse, "audio").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 30 }], magi, "video").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 5 }], magi, "audio").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 45 }], happywan, "video").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 5 }], happywan, "audio").ok, true);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 40 }], magi, "video").ok, false);
    assert.equal(clipsFitStudioModelBudget([{ durationSeconds: 3 }], muse, "video").ok, false);

    const fractional = resolveNormalizedStudioComposition({
      kind: "video",
      prompt: "Exact duration quote test",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: muse,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [{ url: SAMPLE_VIDEO, durationSeconds: 6.25 }],
      referenceAudioUrls: [],
      imageModel: getStudioImageModel("nano-banana-3"),
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.deepEqual(fractional.videoPayload?.referenceVideoSeconds, [6.25]);
    assert.equal(fractional.quoteMicroUsd, 256_500);
  });

  it("validates Kling long image, Midjourney v8.2 prompt limit, and MJ v7 option sanitization", () => {
    const longImg = getStudioImageModel("kling-v4-long-image");
    const videoFallback = getStudioVideoModel("muse-video-2");

    const emptyEcommerce = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: "Tall skincare detail page",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: longImg,
      imageAspectRatio: "1:1",
      imageSize: "2K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: { skill: "ecommerce", length: "medium", singleRole: "subject" },
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(emptyEcommerce.blockingIssue);

    const validEcommerce = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: "Tall skincare detail page",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: longImg,
      imageAspectRatio: "1:1",
      imageSize: "2K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: { skill: "ecommerce", length: "medium", singleRole: "subject" },
      referenceImageUrls: [SAMPLE_IMAGE_1],
      billingEnabled: true,
    });
    assert.equal(validEcommerce.blockingIssue, null);
    assert.equal(
      klingLongImageRequestIssue({
        model: validEcommerce.imagePayload?.model,
        prompt: validEcommerce.imagePayload?.prompt,
        imageSize: validEcommerce.imagePayload?.imageSize,
        numberOfImages: 1,
        aspectRatio: "1:1",
        referenceImages: validEcommerce.imagePayload?.referenceImages,
        longImage: validEcommerce.imagePayload?.longImage,
      }),
      null,
    );

    const mj7 = getStudioImageModel("midjourney-v7");
    assert.equal(
      sanitizeMidjourneyOptions(mj7, { hd: true, raw: true, referenceStrength: 9 }).hd,
      false,
    );
    assert.equal(
      sanitizeMidjourneyOptions(mj7, { hd: true, raw: true, referenceStrength: 9 })
        .referenceStrength,
      3,
    );

    const mj82 = getStudioImageModel("midjourney-v8.2");
    const limit = computeEffectivePromptLimit({
      kind: "image",
      videoModel: videoFallback,
      imageModel: mj82,
      imageAspectRatio: "3:4",
      midjourneyOptions: { hd: true, raw: true, referenceStrength: 1 },
      hasReferenceImages: false,
    });
    assert.equal(limit.maxChars, 1023);
    assert.ok(limit.measureLength("x".repeat(1010)) > 1023);
    const plainMjLimit = computeEffectivePromptLimit({
      kind: "image",
      videoModel: videoFallback,
      imageModel: mj82,
      imageAspectRatio: "1:1",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      hasReferenceImages: false,
    });
    const mjArCase = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: `${"a".repeat(1000)} --ar 3:4`,
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: mj82,
      imageAspectRatio: "1:1",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 4,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.equal(mjArCase.measuredPromptLength, 1017);
    assert.equal(mjArCase.blockingIssue, null);

    const mjQualityFlagCase = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: `${"a".repeat(1001)} --q 2`,
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: mj82,
      imageAspectRatio: "1:1",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 4,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.equal(mjQualityFlagCase.measuredPromptLength, 1018);
    assert.equal(mjQualityFlagCase.blockingIssue, null);

    const mjParagraphCase = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: `${"a".repeat(990)}\n\n${"b".repeat(15)}`,
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: mj82,
      imageAspectRatio: "1:1",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 4,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.equal(mjParagraphCase.measuredPromptLength, 1024);
    assert.ok(mjParagraphCase.blockingIssue);

    for (const mjModelId of ["midjourney-v7", "midjourney-v8.1", "midjourney-v8.2"] as const) {
      for (const flagOnlyPrompt of ["--raw", "--q 2 --ar 16:9"]) {
        const flagOnly = resolveNormalizedStudioComposition({
          kind: "image",
          prompt: flagOnlyPrompt,
          activeModelUnavailable: false,
          isUploading: false,
          videoModel: videoFallback,
          videoComposerMode: "reference",
          videoAspectRatio: "9:16",
          videoDuration: 8,
          videoResolution: "720p",
          videoAudio: true,
          referenceVideoUrls: [],
          referenceAudioUrls: [],
          imageModel: getStudioImageModel(mjModelId),
          imageAspectRatio: "1:1",
          imageSize: "1K",
          imageQuality: "medium",
          imageCount: 4,
          imageBackground: "auto",
          midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
          longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
          referenceImageUrls: [],
          billingEnabled: true,
        });
        assert.ok(flagOnly.blockingIssue);
        if (mjModelId === "midjourney-v8.2") {
          assert.equal(flagOnly.measuredPromptLength, 0);
        }
      }
    }
    assert.equal(plainMjLimit.measureLength("--raw"), 0);

    const mjRawHttpOverflow = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: `cat${" ".repeat(5999)}dog`,
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: mj82,
      imageAspectRatio: "1:1",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 4,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(mjRawHttpOverflow.measuredPromptLength < 1023);
    assert.ok(mjRawHttpOverflow.blockingIssue);

    const failedImageBlocked = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: "Studio product shot",
      activeModelUnavailable: false,
      isUploading: false,
      hasFailedMedia: true,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: getStudioImageModel("nano-banana-3"),
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(failedImageBlocked.blockingIssue);

    const failedVideoBlocked = resolveNormalizedStudioComposition({
      kind: "video",
      prompt: "Slow dolly shot",
      activeModelUnavailable: false,
      isUploading: false,
      hasFailedMedia: true,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: getStudioImageModel("nano-banana-3"),
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(failedVideoBlocked.blockingIssue);

    for (const [modelId, maxChars] of [
      ["muse-video-2", 20_000],
      ["happywan", 20_000],
      ["happywan-prime", 20_000],
      ["magi-2", 15_000],
      ["seedance-2.5", 6_000],
    ] as const) {
      const targetModel = getStudioVideoModel(modelId);
      const atLimit = resolveNormalizedStudioComposition({
        kind: "video",
        prompt: "a".repeat(maxChars),
        activeModelUnavailable: false,
        isUploading: false,
        videoModel: targetModel,
        videoComposerMode: resolveDefaultVideoComposerMode(targetModel),
        videoAspectRatio: targetModel.defaultRatio,
        videoDuration: targetModel.defaultDuration,
        videoResolution: targetModel.defaultResolution,
        videoAudio: true,
        referenceVideoUrls: [],
        referenceAudioUrls: [],
        imageModel: getStudioImageModel("nano-banana-3"),
        imageAspectRatio: "3:4",
        imageSize: "1K",
        imageQuality: "medium",
        imageCount: 1,
        imageBackground: "auto",
        midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
        longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
        referenceImageUrls: [],
        billingEnabled: true,
      });
      assert.equal(atLimit.blockingIssue, null, `Expected ${modelId} to allow ${maxChars} chars`);

      const overLimit = resolveNormalizedStudioComposition({
        kind: "video",
        prompt: "a".repeat(maxChars + 1),
        activeModelUnavailable: false,
        isUploading: false,
        videoModel: targetModel,
        videoComposerMode: resolveDefaultVideoComposerMode(targetModel),
        videoAspectRatio: targetModel.defaultRatio,
        videoDuration: targetModel.defaultDuration,
        videoResolution: targetModel.defaultResolution,
        videoAudio: true,
        referenceVideoUrls: [],
        referenceAudioUrls: [],
        imageModel: getStudioImageModel("nano-banana-3"),
        imageAspectRatio: "3:4",
        imageSize: "1K",
        imageQuality: "medium",
        imageCount: 1,
        imageBackground: "auto",
        midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
        longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
        referenceImageUrls: [],
        billingEnabled: true,
      });
      assert.ok(overLimit.blockingIssue, `Expected ${modelId} to block ${maxChars + 1} chars`);
    }

    const overflowWebpage = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: "Webpage poster layout",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: longImg,
      imageAspectRatio: "1:1",
      imageSize: "2K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: { skill: "webpage", length: "medium", singleRole: "subject" },
      referenceImageUrls: [SAMPLE_IMAGE_1, SAMPLE_IMAGE_2],
      attachedReferenceImageCount: 3,
      billingEnabled: true,
    });
    assert.ok(overflowWebpage.blockingIssue);

    const nano21 = getStudioImageModel("nano-banana-2.1");
    const shortNano21 = resolveNormalizedStudioComposition({
      kind: "image",
      prompt: "hi",
      activeModelUnavailable: false,
      isUploading: false,
      videoModel: videoFallback,
      videoComposerMode: "reference",
      videoAspectRatio: "9:16",
      videoDuration: 8,
      videoResolution: "720p",
      videoAudio: true,
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      imageModel: nano21,
      imageAspectRatio: "3:4",
      imageSize: "1K",
      imageQuality: "medium",
      imageCount: 1,
      imageBackground: "auto",
      midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
      longImageOptions: DEFAULT_LONG_IMAGE_OPTIONS,
      referenceImageUrls: [],
      billingEnabled: true,
    });
    assert.ok(shortNano21.blockingIssue);
  });

  it("computes true minimum starting prices and handles QUOTE_CHANGED requotes with stable idempotency", () => {
    const minimaxMin = quoteStudioModelMinMicroUsd(getStudioVideoModel("minimax-h3"));
    const gpt26Min = quoteStudioModelMinMicroUsd(getStudioImageModel("gpt-image-2.6-flare"));
    assert.equal(
      quoteStudioImageMicroUsd({
        modelId: "gpt-image-1.5",
        aspectRatio: "3:2",
        imageSize: "1K",
        quality: "low",
      }),
      15_600,
    );
    assert.notEqual(getStudioImageModel("gpt-image-1.5").id, "gpt-image-1.5");
    const longImgMin = quoteStudioModelMinMicroUsd(getStudioImageModel("kling-v4-long-image"));
    assert.ok(
      minimaxMin !== null && minimaxMin <= 400_000,
      `Expected minimaxH3 <= $0.40, got ${String(minimaxMin)}`,
    );
    assert.ok(
      gpt26Min !== null && gpt26Min < 54_000,
      `Expected gpt26 < 54000, got ${String(gpt26Min)}`,
    );
    assert.notEqual(getStudioVideoModel("seedance-v1.5-pro").id, "seedance-v1.5-pro");
    assert.ok(
      longImgMin !== null && longImgMin <= 300_000,
      `Expected longImg <= 300000, got ${String(longImgMin)}`,
    );

    const tracker = createStudioSubmissionTracker();
    const key1 = tracker.begin("id-1", 252_000);
    const key2 = tracker.begin("id-1", 256_500);
    assert.equal(key1, key2);
    const requote = readStudioQuoteChangedError(
      { status: 409, code: "QUOTE_CHANGED", details: { microUsd: 256_500 } },
      "id-1",
      key1,
      252_000,
    );
    assert.ok(requote);
    assert.equal(requote.microUsd, 256_500);
    assert.equal(
      readStudioQuoteChangedError(
        { status: 409, code: "QUOTE_CHANGED", details: { microUsd: 250_000 } },
        "id-1",
        key1,
        252_000,
      ),
      null,
    );
    tracker.finish("id-1", key1);
    assert.equal(tracker.currentKey("id-1"), null);
  });

  it("keeps ten references for Muse and both FLUX 3.1 modes", () => {
    const urls = Array.from({ length: 11 }, (_, i) => `https://img.berryon.ai/${i}.png`);
    for (const id of ["muse-image-2", "flux-3.1-image", "flux-3.1-image-fast"] as const) {
      const model = getStudioImageModel(id);
      assert.equal(model.defaultSize, "1K");
      const payload = buildStudioImagePayload({
        model,
        prompt: "Clouds",
        aspectRatio: model.defaultRatio,
        imageSize: "1K",
        quality: model.defaultQuality,
        numberOfImages: 1,
        background: "auto",
        midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
        longImage: DEFAULT_LONG_IMAGE_OPTIONS,
        referenceImageUrls: urls,
        approvedMicroUsd: 45000,
      });
      assert.deepEqual(payload.referenceImages, urls.slice(0, 10));
    }
  });

  it("quotes positive integers across ALL image models and formats studio USD cleanly", () => {
    for (const model of STUDIO_IMAGE_MODELS) {
      for (const size of model.sizes) {
        const maxN = resolveMaxImageCount(model, size);
        const count = model.supportsN ? maxN : 1;
        const quote = quoteStudioImageMicroUsd({
          modelId: model.id,
          aspectRatio: model.defaultRatio,
          imageSize: size,
          quality: model.defaultQuality,
          numberOfImages: count,
          referenceImageCount: model.maxReferenceImages > 0 ? 1 : 0,
          longImage: model.longImage ? DEFAULT_LONG_IMAGE_OPTIONS : undefined,
        });
        assert.ok(typeof quote === "number" && Number.isInteger(quote) && quote > 0);

        const payload = buildStudioImagePayload({
          model,
          prompt: "Editorial commercial shot",
          aspectRatio: model.defaultRatio,
          imageSize: size,
          quality: model.defaultQuality,
          numberOfImages: 4,
          background: model.supportsBackground ? "transparent" : "auto",
          midjourneyOptions: DEFAULT_MIDJOURNEY_OPTIONS,
          longImage: DEFAULT_LONG_IMAGE_OPTIONS,
          referenceImageUrls: [SAMPLE_IMAGE_1, SAMPLE_IMAGE_2],
          approvedMicroUsd: quote,
        });
        if (model.id === "nano-banana-3") {
          assert.equal(
            nanoBanana3RequestIssue({
              model: payload.model,
              imageSize: payload.imageSize,
              numberOfImages: payload.numberOfImages,
              background: payload.background,
            }),
            null,
          );
          if (size === "8K") assert.equal(payload.numberOfImages, 1);
        } else if (model.id !== "kling-v4-long-image") {
          assert.equal(
            payload.referenceImages?.length ?? 0,
            Math.min(2, resolvePublicImageMaxReferenceImages(model.config)),
          );
        }
      }
    }

    for (const model of STUDIO_VIDEO_MODELS) {
      const microUsd = quoteStudioVideoMicroUsd({
        modelId: model.id,
        duration: model.defaultDuration,
        resolution: model.defaultResolution,
      });
      assert.ok(typeof microUsd === "number" && Number.isInteger(microUsd) && microUsd > 0);
    }

    assert.equal(formatStudioUsd(null), null);
    assert.equal(formatStudioUsd(0), null);
    assert.equal(formatStudioUsd(18_000), "$0.018");
    assert.equal(formatStudioUsd(20_000), "$0.02");
    assert.equal(formatStudioUsd(22_500), "$0.023");
    assert.equal(formatStudioUsd(40_320), "$0.041");
    assert.equal(formatStudioUsd(99_900), "$0.10");
    assert.equal(formatStudioUsd(681_600), "$0.69");
    assert.equal(formatStudioUsd(1_517_908), "$1.52");
    assert.equal(
      countStudioVideoPayloadRefs({
        composerMode: "frames",
        model: getStudioVideoModel("happywan"),
        startImageUrl: SAMPLE_IMAGE_1,
        endImageUrl: SAMPLE_IMAGE_2,
        referenceImageUrls: [],
      }),
      2,
    );

    const now = new Date(2026, 4, 28, 15, 0, 0).getTime();
    assert.equal(
      resolveStudioDateBucket(new Date(2026, 4, 28, 9, 0, 0).toISOString(), now),
      "today",
    );
    assert.equal(
      resolveStudioDateBucket(new Date(2026, 4, 27, 18, 0, 0).toISOString(), now),
      "yesterday",
    );
    assert.equal(
      resolveStudioDateBucket(new Date(2026, 4, 20, 12, 0, 0).toISOString(), now),
      "earlier",
    );
  });
});

describe("getStudioDefaults", () => {
  it("starts billed installations on video and key installations on image", () => {
    assert.equal(getStudioDefaults(true).kind, "video");
    assert.equal(getStudioDefaults(true).videoModelId, getStudioVideoModel(undefined).id);
    assert.deepEqual(getStudioDefaults(false), {
      kind: "image",
      videoModelId: "kling-v3-pro",
      imageModelId: "nano-banana-2",
    });
  });
});
