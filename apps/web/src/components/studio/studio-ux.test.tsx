import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MarketingToolTaskSummary } from "@/site/lib/marketing-tools-api";
import { StudioGenerationCard } from "./studio-generation-card";
import { StudioModelFamilyIcon } from "./studio-icons";
import {
  buildStudioHistoryImageMeta,
  extractStudioGeneratedImages,
  isStudioImageKlingLongImageCompatible,
} from "./studio-image-picker";
import { listStudioImageModels, listStudioVideoModels } from "./studio-models";

function makeTask(overrides: Partial<MarketingToolTaskSummary>): MarketingToolTaskSummary {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    projectId: null,
    userId: "user-1",
    type: "image_generate",
    source: "marketing_tool",
    status: "succeeded",
    priority: 0,
    provider: "fal",
    providerModel: "nano-banana-3",
    providerTaskId: null,
    providerRequestId: null,
    reservedMicroUsd: 40000,
    chargedMicroUsd: 40000,
    reservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [],
    startedAt: "2026-12-26T00:00:00.000Z",
    finishedAt: "2026-12-26T00:00:05.000Z",
    heartbeatAt: null,
    createdAt: "2026-12-26T00:00:00.000Z",
    updatedAt: "2026-12-26T00:00:05.000Z",
    ...overrides,
  };
}

describe("Studio UX regressions", () => {
  it("renders a valid monochrome SVG family icon for every Studio video and image model", () => {
    const allIds = [
      ...listStudioVideoModels().map((m) => m.id),
      ...listStudioImageModels().map((m) => m.id),
      "catalog-kling-custom",
      "unknown-custom-model",
    ];
    for (const modelId of allIds) {
      const markup = renderToStaticMarkup(
        createElement(StudioModelFamilyIcon, { modelId, size: 14 }),
      );
      assert.match(markup, /<svg[\s>]/, `expected SVG for ${modelId}`);
    }
  });

  it("extracts and deduplicates succeeded images across batches while skipping videos and failures", () => {
    const tasks: MarketingToolTaskSummary[] = [
      makeTask({
        id: "00000000-0000-4000-8000-000000000010",
        status: "succeeded",
        providerModel: "midjourney-v8.2",
        results: [
          {
            mediaId: "00000000-0000-4000-8000-000000000101",
            url: "https://img.berryon.ai/users/u1/mj-1.png",
            mediaType: "image",
            mimeType: "image/png",
            width: 1024,
            height: 1024,
          },
          {
            mediaId: "00000000-0000-4000-8000-000000000102",
            url: "https://img.berryon.ai/users/u1/mj-2.webp",
            mediaType: "image",
            mimeType: "image/webp",
            width: 1024,
            height: 1024,
          },
          {
            mediaId: "00000000-0000-4000-8000-000000000103",
            url: "https://img.berryon.ai/users/u1/mj-1.png",
            mediaType: "image",
            mimeType: "image/png",
            width: 1024,
            height: 1024,
          },
        ],
      }),
      makeTask({
        id: "00000000-0000-4000-8000-000000000011",
        status: "succeeded",
        type: "video_generate",
        providerModel: "muse-video-2",
        results: [
          {
            mediaId: "00000000-0000-4000-8000-000000000104",
            url: "https://img.berryon.ai/users/u1/vid.mp4",
            mediaType: "video",
          },
        ],
      }),
      makeTask({
        id: "00000000-0000-4000-8000-000000000012",
        status: "failed",
        results: [
          {
            mediaId: "00000000-0000-4000-8000-000000000105",
            url: "https://img.berryon.ai/users/u1/failed.png",
            mediaType: "image",
          },
        ],
      }),
    ];

    const items = extractStudioGeneratedImages(tasks, {
      "00000000-0000-4000-8000-000000000101": {
        width: 1024,
        height: 1024,
        fileSize: 2048,
        mimeType: "image/png",
      },
      "00000000-0000-4000-8000-000000000102": {
        width: 1024,
        height: 1024,
        fileSize: 2048,
        mimeType: "image/webp",
      },
    });
    assert.equal(items.length, 2);
    assert.equal(items[0]?.url, "https://img.berryon.ai/users/u1/mj-1.png");
    assert.equal(items[1]?.url, "https://img.berryon.ai/users/u1/mj-2.webp");
    assert.equal(isStudioImageKlingLongImageCompatible(items[0]!), true);
    assert.equal(isStudioImageKlingLongImageCompatible(items[1]!), false);
    assert.deepEqual(buildStudioHistoryImageMeta(items[0]!), {
      width: 1024,
      height: 1024,
      mimeType: "image/png",
      fileSize: 2048,
    });

    const missingSizeItems = extractStudioGeneratedImages(tasks);
    assert.equal(buildStudioHistoryImageMeta(missingSizeItems[0]!), undefined);
    assert.equal(isStudioImageKlingLongImageCompatible(missingSizeItems[0]!), false);

    assert.equal(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/mismatch.webp",
        mimeType: "image/png",
        width: 1024,
        height: 1024,
        fileSize: 2048,
      }),
      undefined,
    );
    assert.equal(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/fake.png",
        mimeType: "video/mp4",
        width: 1024,
        height: 1024,
        fileSize: 2048,
      }),
      undefined,
    );
    assert.equal(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/anim.gif",
        mimeType: "image/png",
        width: 1024,
        height: 1024,
        fileSize: 2048,
      }),
      undefined,
    );
    assert.equal(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/photo.avif",
        mimeType: "image/jpeg",
        width: 1024,
        height: 1024,
        fileSize: 2048,
      }),
      undefined,
    );
    assert.deepEqual(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/extensionless-id",
        mimeType: "image/png",
        width: 1024,
        height: 1024,
        fileSize: 2048,
      }),
      {
        width: 1024,
        height: 1024,
        mimeType: "image/png",
        fileSize: 2048,
      },
    );
    assert.equal(
      buildStudioHistoryImageMeta({
        url: "https://img.berryon.ai/users/u1/too-large.png",
        mimeType: "image/png",
        width: 1024,
        height: 1024,
        fileSize: 34 * 1024 * 1024,
      })?.fileSize,
      34 * 1024 * 1024,
    );
  });

  it("offers reuse per task source and keeps paid upscales off StudioGenerationCard", () => {
    const noop = () => {};
    const videoTask = makeTask({
      id: "00000000-0000-4000-8000-000000000020",
      type: "video_generate",
      providerModel: "happywan-prime",
      marketingTool: { toolSlug: "ai-image-upscaler" },
      results: [
        {
          mediaId: "00000000-0000-4000-8000-000000000201",
          url: "https://img.berryon.ai/users/u1/clip.mp4",
          mediaType: "video",
          mimeType: "video/mp4",
          width: 720,
          height: 1280,
        },
      ],
    });
    assert.equal("requestPayload" in videoTask, false);

    const videoMarkupZh = renderToStaticMarkup(
      createElement(StudioGenerationCard, {
        task: videoTask,
        locale: "zh-CN",
        onOpenDetail: noop,
        onRemix: noop,
        onAnimateImage: noop,
        onDownload: noop,
        onCancel: noop,
        onRetry: noop,
        onDelete: noop,
      }),
    );
    assert.ok(videoMarkupZh.includes("高清放大"), `expected tool title in ${videoMarkupZh}`);
    assert.equal(videoMarkupZh.includes("视频创作"), false);

    const imageTask = makeTask({
      id: "00000000-0000-4000-8000-000000000021",
      type: "image_generate",
      providerModel: "nano-banana-3",
      results: [
        {
          mediaId: "00000000-0000-4000-8000-000000000202",
          url: "https://img.berryon.ai/users/u1/photo.png",
          mediaType: "image",
          mimeType: "image/png",
          width: 1024,
          height: 1024,
        },
      ],
    });

    const imageMarkup = renderToStaticMarkup(
      createElement(StudioGenerationCard, {
        task: imageTask,
        locale: "zh-CN",
        onOpenDetail: noop,
        onRemix: noop,
        onAnimateImage: noop,
        onDownload: noop,
        onCancel: noop,
        onRetry: noop,
        onDelete: noop,
      }),
    );
    assert.match(imageMarkup, /data-studio-card-animate/);
    assert.doesNotMatch(imageMarkup, /data-studio-card-remix/);
    assert.doesNotMatch(imageMarkup, /2×/);
  });
});
