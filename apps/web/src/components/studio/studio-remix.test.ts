import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StudioImageGeneration, StudioTask, StudioVideoGeneration } from "./studio-api";
import { listStudioImageModels, listStudioVideoModels } from "./studio-models";
import {
  getStudioRemixKind,
  getStudioTaskTemplate,
  keepUploadedReferences,
  resolveStudioRemix,
} from "./studio-remix";

const PHOTO = "https://img.berryon.ai/users/u1/a.png";
const models = { video: listStudioVideoModels(), image: listStudioImageModels() };

function task(overrides: Partial<StudioTask>): StudioTask {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    projectId: null,
    userId: "user-1",
    type: "image_generate",
    source: "marketing_tool",
    status: "succeeded",
    priority: 0,
    provider: "apimart",
    providerModel: "nano-banana-3",
    providerTaskId: null,
    providerRequestId: null,
    reservedMicroUsd: 250080,
    chargedMicroUsd: 250080,
    reservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [],
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-12-26T00:00:00.000Z",
    updatedAt: "2026-12-26T00:00:05.000Z",
    marketingTool: { toolSlug: "model-generator" },
    ...overrides,
  };
}

function image(overrides: Partial<StudioImageGeneration> = {}): StudioImageGeneration {
  return {
    kind: "image",
    remixable: true,
    prompt: "一张海报",
    aspectRatio: "4:5",
    imageSize: "2K",
    quality: null,
    numberOfImages: 3,
    width: null,
    height: null,
    background: null,
    midjourneyOptions: null,
    longImage: null,
    referenceImages: [PHOTO],
    missingReferences: 0,
    ...overrides,
  };
}

function video(overrides: Partial<StudioVideoGeneration> = {}): StudioVideoGeneration {
  return {
    kind: "video",
    remixable: true,
    prompt: "镜头推近",
    aspectRatio: "16:9",
    duration: 8,
    resolution: "1080p",
    generateAudio: null,
    inputMode: null,
    startImage: null,
    endImage: null,
    referenceImages: [],
    referenceVideos: [],
    referenceAudios: [],
    missingReferences: 0,
    ...overrides,
  };
}

describe("Studio remix", () => {
  it("restores PixVerse auto only with retained reference images", () => {
    for (const referenceImages of [[], [PHOTO]]) {
      const remix = resolveStudioRemix(
        task({
          type: "video_generate",
          providerModel: "pixverse-v7",
          generation: video({ aspectRatio: "auto", referenceImages }),
        }),
        models,
      );
      assert.ok(remix?.type === "composer" && remix.state.target === "video");
      assert.equal(remix.state.video.mode, "reference");
      assert.equal(remix.state.video.aspectRatio, referenceImages.length ? "auto" : "9:16");
      assert.deepEqual(
        remix.state.video.referenceImages.map((item) => item.uploadedUrl),
        referenceImages,
      );
    }
  });

  it("refills image settings and references without uploading them again", () => {
    const remix = resolveStudioRemix(task({ generation: image() }), models);
    assert.ok(remix?.type === "composer" && remix.state.target === "image");
    assert.equal(remix.state.prompt, "一张海报");
    assert.equal(remix.state.image.model.id, "nano-banana-3");
    assert.equal(remix.state.image.aspectRatio, "4:5");
    assert.equal(remix.state.image.size, "2K");
    assert.equal(remix.state.image.count, 3);
    assert.equal(remix.state.image.referenceImages[0]?.uploadedUrl, PHOTO);
    assert.equal(remix.omittedReferences, 0);
  });

  it("restores frame mode and reports references the model cannot take", () => {
    const frames = resolveStudioRemix(
      task({
        type: "video_generate",
        providerModel: "kling-v4.5-preview",
        generation: video({ startImage: PHOTO, inputMode: "first-frame" }),
      }),
      models,
    );
    assert.ok(frames?.type === "composer" && frames.state.target === "video");
    assert.equal(frames.state.video.mode, "frames");
    assert.equal(frames.state.video.duration, 8);
    assert.equal(frames.state.video.resolution, "1080p");
    assert.equal(frames.state.video.startFrame?.uploadedUrl, PHOTO);

    const references = resolveStudioRemix(
      task({
        type: "video_generate",
        providerModel: "muse-video-2",
        generation: video({
          aspectRatio: "9:16",
          referenceImages: [PHOTO],
          referenceVideos: [
            { url: "https://img.berryon.ai/users/u1/a.mp4", durationSeconds: 6 },
            { url: "https://img.berryon.ai/users/u1/b.mp4", durationSeconds: 29 },
          ],
          missingReferences: 1,
        }),
      }),
      models,
    );
    assert.ok(references?.type === "composer" && references.state.target === "video");
    assert.equal(references.state.video.mode, "reference");
    assert.equal(references.state.video.referenceVideos.length, 1);
    assert.equal(references.omittedReferences, 2);
  });

  it("falls back to valid defaults when saved settings no longer exist", () => {
    const remix = resolveStudioRemix(
      task({ generation: image({ aspectRatio: "99:1", imageSize: "16K", numberOfImages: 40 }) }),
      models,
    );
    assert.ok(remix?.type === "composer" && remix.state.target === "image");
    const { model } = remix.state.image;
    assert.ok(model.ratios.includes(remix.state.image.aspectRatio));
    assert.ok(model.sizes.includes(remix.state.image.size));
    assert.ok(remix.state.image.count <= model.maxImages);
  });

  it("never switches to another model when the original is paused", () => {
    assert.deepEqual(
      resolveStudioRemix(task({ generation: image() }), { video: models.video, image: [] }),
      { type: "model-unavailable" },
    );
  });

  it("treats a slug without a registered template as plain work", () => {
    const clip = task({
      type: "video_generate",
      marketingTool: { toolSlug: "unregistered-template" },
      generation: {
        kind: "template",
        aspectRatio: "9:16",
        duration: 8,
        resolution: "720p",
        generateAudio: null,
        input: null,
      },
    });
    assert.equal(getStudioTaskTemplate(clip), null);
    assert.equal(resolveStudioRemix(clip, models), null);
  });

  it("offers no reuse for upscales, template stages or hidden prompts", () => {
    assert.equal(
      getStudioRemixKind(task({ generation: { kind: "upscale", sourceImage: PHOTO, factor: 2 } })),
      null,
    );
    assert.equal(getStudioRemixKind(task({ generation: { kind: "template-stage" } })), null);
    assert.equal(getStudioRemixKind(task({ generation: image({ remixable: false }) })), null);
  });

  it("keeps only finished uploads and drops their local previews", () => {
    assert.deepEqual(
      keepUploadedReferences([
        { id: "a", previewUrl: "blob:local", uploadedUrl: PHOTO, uploading: true, probing: true },
        { id: "b", previewUrl: "blob:pending", uploading: true },
      ]),
      [{ id: "a", previewUrl: PHOTO, uploadedUrl: PHOTO, uploading: false, probing: false }],
    );
  });
});
