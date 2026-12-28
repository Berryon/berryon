import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  buildCanvasMetaFromTaskResult,
  buildPlaceholderOptionsFromTask,
} from "./generation-task-canvas-meta";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const USER_ID = "user-1";
const TASK_ID = "00000000-0000-4000-8000-000000000002";
const MEDIA_ID = "00000000-0000-4000-8000-000000000003";

function makeTask(overrides: Partial<GenerationTaskSummary>): GenerationTaskSummary {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    userId: USER_ID,
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: {
      operation: "generate",
      metadata: {
        moodboard: {
          id: "00000000-0000-4000-8000-000000000004",
          name: "Editorial Glass",
          styleSummary: "Soft daylight, reflective glass.",
          sourceReferenceImages: ["https://img.berryon.ai/mood.png"],
          appliedReferenceImages: ["https://img.berryon.ai/mood.png"],
          truncated: false,
        },
        agentArtifact: {
          intent: "refined final product render",
          supersedesShapeIds: ["shape:initial"],
        },
      },
      payload: {
        projectId: PROJECT_ID,
        prompt: "poster for an apple car campaign",
        model: "gpt-image-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        quality: "high",
        width: 1536,
        height: 1024,
      },
    },
    provider: "fal",
    providerModel: "gpt-image-2",
    providerTaskId: null,
    providerRequestId: null,
    reservedMicroUsd: 6,
    reservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-05-05T00:00:00.000Z",
    updatedAt: "2026-05-05T00:01:00.000Z",
    ...overrides,
  };
}

test("buildCanvasMetaFromTaskResult creates full AI metadata for placed image task results", () => {
  const task = makeTask({});
  const meta = buildCanvasMetaFromTaskResult(task, {
    result: {
      mediaId: MEDIA_ID,
      mediaType: "image",
      url: "https://example.com/result.png",
    },
    outputIndex: 0,
    name: "Apple car poster",
  });

  assert.equal(meta.source, "ai-generated");
  assert.equal(meta.name, "Apple car poster");
  assert.equal(meta.mediaType, "image");
  assert.equal(meta.imageId, MEDIA_ID);
  assert.equal(meta.modelId, "gpt-image-2");
  assert.equal(meta.modelName, "GPT-Image-2");
  assert.deepEqual(meta.moodboard, {
    id: "00000000-0000-4000-8000-000000000004",
    name: "Editorial Glass",
    styleSummary: "Soft daylight, reflective glass.",
    sourceReferenceImages: ["https://img.berryon.ai/mood.png"],
    appliedReferenceImages: ["https://img.berryon.ai/mood.png"],
    truncated: false,
  });
  assert.equal(meta.prompt, "poster for an apple car campaign");
  assert.equal(meta.artifactIntent, "refined final product render");
  assert.deepEqual(meta.supersedesShapeIds, ["shape:initial"]);
  assert.equal(meta.aspectRatio, "3:2");
  assert.equal(meta.imageSize, "1K");
  assert.equal(meta.quality, "high");
  assert.equal(meta.requestedWidth, 1536);
  assert.equal(meta.requestedHeight, 1024);
  assert.deepEqual(meta.generation, {
    version: 1,
    taskId: TASK_ID,
    outputIndex: 0,
    status: "applied",
    mediaType: "image",
    mediaId: MEDIA_ID,
  });
  assert.equal("undefinedField" in meta, false);
});

test("task restoration retains revision sources without an artifact description", () => {
  const task = makeTask({
    requestPayload: {
      operation: "generate",
      metadata: { agentArtifact: { supersedesShapeIds: ["shape:original"] } },
      payload: {
        projectId: PROJECT_ID,
        prompt: "Edit the room",
        model: "gpt-image-2",
        aspectRatio: "4:3",
        imageSize: "1K",
        numberOfImages: 1,
      },
    },
  });
  const meta = buildCanvasMetaFromTaskResult(task, {
    result: { mediaId: MEDIA_ID, mediaType: "image", url: "https://example.com/result.png" },
    outputIndex: 0,
    name: "Room revision",
  });
  assert.deepEqual(meta.supersedesShapeIds, ["shape:original"]);
  assert.equal(meta.artifactIntent, undefined);
  assert.deepEqual(buildPlaceholderOptionsFromTask(task, 0).supersedesShapeIds, ["shape:original"]);
});

test("buildCanvasMetaFromTaskResult creates video metadata for placed video task results", () => {
  const task = makeTask({
    type: "video_generate",
    providerModel: "seedance-2.0",
    requestPayload: {
      projectId: PROJECT_ID,
      prompt: "slow cinematic reveal",
      model: "seedance-2.0",
      aspectRatio: "16:9",
      duration: 5,
      resolution: "720p",
    },
  });
  const meta = buildCanvasMetaFromTaskResult(task, {
    result: {
      mediaId: MEDIA_ID,
      mediaType: "video",
      url: "https://example.com/result.mp4",
    },
    outputIndex: 0,
    name: "Cinematic reveal",
  });

  assert.equal(meta.source, "ai-generated");
  assert.equal(meta.mediaType, "video");
  assert.equal(meta.videoUrl, "https://example.com/result.mp4");
  assert.equal(meta.modelId, "seedance-2.0");
  assert.equal(meta.modelName, "Seedance 2.0");
  assert.equal(meta.prompt, "slow cinematic reveal");
  assert.equal(meta.aspectRatio, "16:9");
  assert.equal(meta.duration, 5);
  assert.equal(meta.resolution, "720p");
});

test("buildPlaceholderOptionsFromTask derives retry placeholders from generation task payload", () => {
  const task = makeTask({
    id: "00000000-0000-4000-8000-000000000004",
    status: "queued",
  });

  assert.deepEqual(buildPlaceholderOptionsFromTask(task, 0), {
    taskId: "00000000-0000-4000-8000-000000000004",
    outputIndex: 0,
    aspectRatio: "3:2",
    modelId: "gpt-image-2",
    modelName: "GPT-Image-2",
    prompt: "poster for an apple car campaign",
    imageSize: "1K",
    mediaType: "image",
    source: "generating",
    artifactIntent: "refined final product render",
    supersedesShapeIds: ["shape:initial"],
    quality: "high",
    requestedWidth: 1536,
    requestedHeight: 1024,
  });
});

test("Midjourney controls survive retry placeholders and completed canvas metadata", () => {
  const task = makeTask({
    provider: "apimart",
    providerModel: "midjourney-v8.2",
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "editorial portrait",
        model: "midjourney-v8.2",
        aspectRatio: "4:5",
        imageSize: "2K",
        numberOfImages: 4,
        midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.7 },
      },
    },
  });

  assert.deepEqual(buildPlaceholderOptionsFromTask(task, 2).midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 1.7,
  });
  const meta = buildCanvasMetaFromTaskResult(task, {
    result: {
      mediaId: MEDIA_ID,
      mediaType: "image",
      url: "https://example.com/midjourney.png",
    },
    outputIndex: 2,
    name: "Editorial portrait",
  });
  assert.deepEqual(meta.midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 1.7,
  });
});

test("Inpaint restores its task binding and prompt from the saved task after refresh", () => {
  const task = makeTask({
    providerModel: "fal-ai/nano-banana-2/edit",
    requestPayload: {
      operation: "inpaint",
      payload: {
        projectId: PROJECT_ID,
        prompt: "red hat",
        imageData: "https://img.berryon.ai/original.png",
        maskData: "https://img.berryon.ai/mask.png",
      },
    },
  });
  const restored = buildPlaceholderOptionsFromTask(JSON.parse(JSON.stringify(task)), 0);
  assert.equal(restored.taskId, TASK_ID);
  assert.equal(restored.prompt, "red hat");
  assert.equal(restored.modelId, "fal-ai/nano-banana-2/edit");
  assert.equal(restored.modelName, "Studio edit");
  assert.equal(restored.mediaType, "image");
});

test("functional tool tasks emit capability labels instead of underlying vendor model names", () => {
  const nb3Upscale = buildPlaceholderOptionsFromTask(
    makeTask({
      providerModel: "nano-banana-3",
      requestPayload: {
        operation: "upscale",
        payload: {
          projectId: PROJECT_ID,
          imageData: "https://img.berryon.ai/orig.png",
          engine: "nano-banana-3",
          targetResolution: "4K",
          upscaleFactor: "x2",
        },
      },
    }),
    0,
  );
  assert.equal(nb3Upscale.modelName, "Quality HD · 4K");

  const fastUpscale = buildPlaceholderOptionsFromTask(
    makeTask({
      providerModel: "fal-ai/seedvr/upscale/image",
      requestPayload: {
        operation: "upscale",
        payload: {
          projectId: PROJECT_ID,
          imageData: "https://img.berryon.ai/orig.png",
          engine: "seedvr",
          upscaleFactor: "x2",
        },
      },
    }),
    0,
  );
  assert.equal(fastUpscale.modelName, "Fast HD · 2×");

  const bgRemove = buildPlaceholderOptionsFromTask(
    makeTask({
      providerModel: "bria-rmbg-2.0",
      requestPayload: {
        operation: "bg_remove",
        payload: { projectId: PROJECT_ID, imageData: "https://img.berryon.ai/orig.png" },
      },
    }),
    0,
  );
  assert.equal(bgRemove.modelName, "Remove background");

  const angle = buildPlaceholderOptionsFromTask(
    makeTask({
      providerModel: "fal-ai/qwen-image-edit-2511-multiple-angles",
      requestPayload: {
        operation: "angle",
        payload: {
          projectId: PROJECT_ID,
          imageData: "https://img.berryon.ai/orig.png",
          horizontal: -45,
          vertical: 30,
          zoom: 5,
          outputSize: { width: 1312, height: 752 },
        },
      },
    }),
    0,
  );
  assert.equal(angle.modelName, "Qwen Image Edit 2511 Multiple Angles");
  assert.equal(angle.prompt, "Multi-angle");
  const expand = buildPlaceholderOptionsFromTask(
    makeTask({
      providerModel: "fal-ai/flux-2-pro/outpaint",
      requestPayload: {
        operation: "expand",
        payload: {
          projectId: PROJECT_ID,
          imageData: "https://img.berryon.ai/orig.png",
          sourceWidth: 1000,
          sourceHeight: 1000,
          targetWidth: 1250,
          targetHeight: 1250,
          offsetX: 125,
          offsetY: 125,
        },
      },
    }),
    0,
  );
  assert.equal(expand.modelName, "Expand");

  const videoEdit = buildPlaceholderOptionsFromTask(
    makeTask({
      type: "video_edit",
      providerModel: "happy-horse",
      requestPayload: {
        projectId: PROJECT_ID,
        prompt: "Change lighting to dusk",
        videoUrl: "https://img.berryon.ai/clip.mp4",
        inputDuration: 5,
        inputWidth: 1280,
        inputHeight: 720,
        resolution: "720p",
        model: "happy-horse",
      },
    }),
    0,
  );
  assert.equal(videoEdit.modelName, "Video edit");
});

test("keeps the user's canvas prompt when applying a task with provider instructions", () => {
  const task = makeTask({});
  const meta = buildCanvasMetaFromTaskResult(task, {
    result: { mediaId: MEDIA_ID, mediaType: "image", url: "https://example.com/result.png" },
    outputIndex: 0,
    name: "Lamp",
    userPrompt: "A terracotta lamp",
  });
  assert.equal(meta.prompt, "A terracotta lamp");
});
