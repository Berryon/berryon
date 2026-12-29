import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { env } from "@/env";
import type { StudioImageGeneration, StudioTask, StudioVideoGeneration } from "./studio-api";
import {
  describeStudioFields,
  describeStudioMedia,
  formatStudioCharge,
  formatUpscaleLabel,
} from "./studio-detail-fields";
import { getStudioVideoModel } from "./studio-models";

const PHOTO = "https://img.berryon.ai/users/u1/a.png";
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

describe("Studio detail fields", () => {
  it("lists only the settings a task has", () => {
    const labels = (fields: { label: string }[]) => fields.map((field) => field.label);
    assert.deepEqual(
      describeStudioFields({
        task: task({ generation: image() }),
        resultSize: { width: 1792, height: 2400 },
        locale: "zh-CN",
      }),
      [
        { label: "画面比例", value: "4:5" },
        { label: "分辨率", value: "2K", hint: "1792 × 2400" },
        { label: "张数", value: "3 张" },
        { label: "费用", value: "$0.251" },
      ],
    );
    const kling = task({
      type: "video_generate",
      providerModel: "kling-v4.5-preview",
      generation: video({ startImage: PHOTO }),
    });
    const fields = describeStudioFields({
      task: kling,
      videoModel: getStudioVideoModel("kling-v4.5-preview"),
      locale: "zh-CN",
    });
    assert.deepEqual(labels(fields), ["画面比例", "时长", "清晰度", "声音", "费用"]);
    assert.equal(fields[0]?.value, "跟随首帧");
    const [museRatio] = describeStudioFields({
      task: { ...kling, providerModel: "muse-video-2" },
      videoModel: getStudioVideoModel("muse-video-2"),
      locale: "zh-CN",
    });
    assert.equal(museRatio?.value, "16:9");
    assert.deepEqual(describeStudioMedia(kling, "zh-CN"), [
      { label: "首帧", images: [{ url: PHOTO }], clips: [] },
    ]);
  });

  it("names an upscale by the factor that was used", () => {
    assert.equal(formatUpscaleLabel(4, "zh-CN"), "4× 高清放大");
    assert.equal(formatUpscaleLabel(null, "en"), "Upscale");
  });
});

describe("formatStudioCharge", () => {
  it("shows a desktop cost only for Cloud tasks with a known amount", () => {
    const selfHost = env.VITE_SELF_HOST_MODE;
    env.VITE_SELF_HOST_MODE = true;
    try {
      const cloud = { provider: "desktop_cloud" };
      assert.equal(formatStudioCharge(task({}), "en"), null);
      assert.equal(formatStudioCharge(task(cloud), "en"), "$0.251");
      const unknown = task({ ...cloud, reservedMicroUsd: 0, chargedMicroUsd: 0 });
      assert.equal(formatStudioCharge(unknown, "en"), null);
    } finally {
      env.VITE_SELF_HOST_MODE = selfHost;
    }
  });
});
