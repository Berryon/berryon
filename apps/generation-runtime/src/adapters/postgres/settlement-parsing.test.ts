import type { LayerMetadata } from "@repo/shared";
import { describe, expect, it } from "vitest";
import {
  mediaCdnUrl,
  parseImageArtifacts,
  parseVideoArtifacts,
  readImageLabels,
  readImageOperation,
  readVideoLabels,
  usageOperationForTask,
} from "./settlement-parsing";
import type { SettlementTaskRow } from "./settlement-types";

function task(overrides: Partial<SettlementTaskRow> = {}): SettlementTaskRow {
  return {
    taskId: "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
    projectId: "56d6a939-55f9-4380-83f7-2452ce06b27a",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "running",
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "a berry",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
    },
    provider: "fal",
    providerModel: "nano-banana-2",
    creditsReserved: 12,
    creditsFromDaily: 12,
    creditsFromSubscription: 0,
    creditsFromPermanent: 0,
    creditsReservationStatus: "reserved",
    stateVersion: 2,
    cancellationRequestedAt: null,
    createdAt: new Date("2026-08-18T00:00:00.000Z"),
    errorCode: null,
    deletedAt: null,
    ...overrides,
  };
}

const TASK_ID = "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9";
const ATTEMPT_ID = "3df15a91-21f7-4088-9971-ae3439651409";

function layerMetadata(layerIndex: number): LayerMetadata {
  return {
    layerType: layerIndex === 0 ? "background" : "subject",
    layerIndex,
    decompositionStrategy: "seedream-layerize",
    processingMode: "fast",
    bbox: { x: 0, y: 0, w: 1, h: 1 },
  };
}

function imageArtifact(index: number, metadata?: LayerMetadata) {
  return {
    r2Key: `generation-results/${TASK_ID}/${ATTEMPT_ID}/${index}`,
    mediaType: "image" as const,
    width: 1024,
    height: 1024,
    fileSize: 100,
    mimeType: "image/png",
    ...(metadata ? { layerMetadata: metadata } : {}),
  };
}

describe("Workflow settlement parsing", () => {
  it("accepts 64 Bria layers only for Bria tasks and preserves editable metadata", () => {
    const artifacts = Array.from({ length: 64 }, (_, index) =>
      imageArtifact(index, {
        ...layerMetadata(index),
        decompositionStrategy: "bria-ad-delayer",
        canvasSize: { width: 800, height: 600 },
        editable: {
          kind: "vector",
          color: "#ffffff",
          borderRadius: 0,
          borderWidth: 0,
          borderColor: "#00000000",
        },
      }),
    );
    expect(
      parseImageArtifacts(artifacts, TASK_ID, ATTEMPT_ID, "decompose", "bria-ad-delayer")[0],
    ).toMatchObject({ layerMetadata: { editable: { kind: "vector" } } });
    expect(() =>
      parseImageArtifacts(artifacts, TASK_ID, ATTEMPT_ID, "decompose", "seedream-5-pro"),
    ).toThrow("seventeen");
    expect(() =>
      parseImageArtifacts(
        artifacts.slice(0, 1),
        TASK_ID,
        ATTEMPT_ID,
        "decompose",
        "seedream-5-pro",
      ),
    ).toThrow("provider model");
    expect(() =>
      parseImageArtifacts(
        [...artifacts, imageArtifact(64)],
        TASK_ID,
        ATTEMPT_ID,
        "decompose",
        "bria-ad-delayer",
      ),
    ).toThrow("sixty-four");
  });
  it("accepts contiguous deterministic raster image artifacts", () => {
    const artifacts = parseImageArtifacts(
      [
        {
          r2Key:
            "generation-results/5f03e8d6-b56f-46ef-a536-bd4e8ec533f9/3df15a91-21f7-4088-9971-ae3439651409/0",
          mediaType: "image",
          width: 1024,
          height: 1024,
          fileSize: 100,
          mimeType: "image/jpeg",
        },
      ],
      "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
      "3df15a91-21f7-4088-9971-ae3439651409",
    );
    expect(artifacts).toHaveLength(1);
    expect(() =>
      parseImageArtifacts(
        [{ ...artifacts[0], r2Key: artifacts[0].r2Key.replace(/\/0$/, "/1") }],
        "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
        "3df15a91-21f7-4088-9971-ae3439651409",
      ),
    ).toThrow("deterministic and contiguous");
    expect(() =>
      parseImageArtifacts(
        [{ ...artifacts[0], mimeType: "image/svg+xml" }],
        "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
        "3df15a91-21f7-4088-9971-ae3439651409",
      ),
    ).toThrow();
  });

  it("accepts up to 17 decompose layers, preserves LayerMetadata, and rejects gaps", () => {
    const artifacts = Array.from({ length: 17 }, (_, index) =>
      imageArtifact(index, layerMetadata(index)),
    );
    const parsed = parseImageArtifacts(artifacts, TASK_ID, ATTEMPT_ID, "decompose");

    expect(parsed).toHaveLength(17);
    expect(parsed[0]).toMatchObject({ layerMetadata: layerMetadata(0) });
    expect(parsed[16]).toMatchObject({ layerMetadata: layerMetadata(16) });

    expect(() =>
      parseImageArtifacts(
        [...artifacts, imageArtifact(17, layerMetadata(17))],
        TASK_ID,
        ATTEMPT_ID,
        "decompose",
      ),
    ).toThrow("between one and seventeen");
    expect(() =>
      parseImageArtifacts(
        [imageArtifact(0, layerMetadata(0)), imageArtifact(2, layerMetadata(2))],
        TASK_ID,
        ATTEMPT_ID,
        "decompose",
      ),
    ).toThrow("deterministic and contiguous");
  });

  it("keeps ordinary image artifact limits and requires aligned decompose metadata", () => {
    expect(() =>
      parseImageArtifacts(
        Array.from({ length: 5 }, (_, index) => imageArtifact(index)),
        TASK_ID,
        ATTEMPT_ID,
      ),
    ).toThrow("between one and four");
    expect(() => parseImageArtifacts([imageArtifact(0)], TASK_ID, ATTEMPT_ID, "decompose")).toThrow(
      "require layer metadata",
    );
    expect(() =>
      parseImageArtifacts([imageArtifact(0, layerMetadata(1))], TASK_ID, ATTEMPT_ID, "decompose"),
    ).toThrow("deterministic and contiguous");
  });

  it("extracts labels and operation semantics for every image operation", () => {
    expect(readImageLabels(task())).toEqual({
      operation: "generate",
      prompt: "a berry",
      negativePrompt: null,
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K",
    });
    expect(
      readImageLabels(
        task({
          requestPayload: {
            operation: "upscale",
            payload: { imageData: "https://img.berryon.ai/input.png", upscaleFactor: "x2" },
          },
        }),
      ),
    ).toMatchObject({ operation: "upscale", prompt: "Upscale x2", model: "nano-banana-2" });
    expect(
      readImageLabels(
        task({
          requestPayload: {
            operation: "bg_remove",
            payload: { imageData: "https://img.berryon.ai/input.png" },
          },
        }),
      ),
    ).toMatchObject({ operation: "bg_remove", prompt: "Remove background" });
    expect(
      readImageLabels(
        task({
          requestPayload: {
            operation: "expand",
            payload: {
              imageData: "https://img.berryon.ai/input.png",
              sourceWidth: 100,
              sourceHeight: 100,
              targetWidth: 200,
              targetHeight: 200,
              offsetX: 0,
              offsetY: 0,
            },
          },
        }),
      ),
    ).toMatchObject({ operation: "expand", prompt: "Expand image" });
    const decomposeTask = task({
      providerModel: "seedream-5-pro",
      requestPayload: {
        operation: "decompose",
        payload: {
          projectId: "56d6a939-55f9-4380-83f7-2452ce06b27a",
          imageUrl: "https://img.berryon.ai/input.png",
          mode: "fast",
        },
      },
    });
    expect(readImageOperation(decomposeTask)).toBe("decompose");
    expect(readImageLabels(decomposeTask)).toEqual({
      operation: "decompose",
      prompt: "Decompose layers",
      negativePrompt: null,
      model: "seedream-5-pro",
      aspectRatio: null,
      imageSize: null,
    });
    expect(usageOperationForTask(decomposeTask)).toBe("decompose");
  });

  it("parses exactly one deterministic video artifact and video labels", () => {
    const videoTask = task({
      type: "video_generate",
      requestPayload: {
        operation: "video_generate",
        payload: {
          projectId: "56d6a939-55f9-4380-83f7-2452ce06b27a",
          prompt: "a berry waving",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 8,
          resolution: "720p",
        },
      },
    });
    expect(readVideoLabels(videoTask)).toMatchObject({
      prompt: "a berry waving",
      model: "veo-3.1-fast-generate-preview",
      aspectRatio: "16:9",
      duration: 8,
      resolution: "720p",
    });
    const artifacts = parseVideoArtifacts(
      [
        {
          r2Key:
            "generation-results/5f03e8d6-b56f-46ef-a536-bd4e8ec533f9/3df15a91-21f7-4088-9971-ae3439651409/0",
          mediaType: "video",
          width: 1280,
          height: 720,
          duration: 8,
          fileSize: 1234,
          mimeType: "video/mp4",
        },
      ],
      "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
      "3df15a91-21f7-4088-9971-ae3439651409",
    );
    expect(artifacts[0]).toMatchObject({ mediaType: "video", duration: 8 });
    const videoKey = artifacts[0]?.r2Key;
    if (!videoKey) throw new Error("expected a parsed video key");
    const videoArtifact = {
      r2Key: videoKey,
      mediaType: "video" as const,
      width: 1280,
      height: 720,
      duration: 8,
      fileSize: 1234,
      mimeType: "video/mp4" as const,
    };
    const withCover = parseVideoArtifacts(
      [
        {
          ...videoArtifact,
          cover: {
            r2Key: `${videoKey}_cover.webp`,
            mediaType: "image",
            width: 960,
            height: 540,
            fileSize: 4321,
            mimeType: "image/webp",
          },
        },
      ],
      "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
      "3df15a91-21f7-4088-9971-ae3439651409",
    );
    expect(withCover[0]?.cover).toMatchObject({ mimeType: "image/webp", width: 960 });
    expect(() =>
      parseVideoArtifacts(
        [
          {
            ...videoArtifact,
            cover: {
              r2Key: "generation-results/other/attempt/0_cover.webp",
              mediaType: "image",
              width: 960,
              height: 540,
              fileSize: 4321,
              mimeType: "image/webp",
            },
          },
        ],
        "5f03e8d6-b56f-46ef-a536-bd4e8ec533f9",
        "3df15a91-21f7-4088-9971-ae3439651409",
      ),
    ).toThrow("video cover key");
    expect(() =>
      parseVideoArtifacts(
        [{ ...artifacts[0], mimeType: "video/avi", duration: 8 }],
        videoTask.taskId,
        "3df15a91-21f7-4088-9971-ae3439651409",
      ),
    ).toThrow();
    expect(usageOperationForTask(videoTask)).toBe("text-to-video");
  });

  it("constructs canonical CDN URLs without accepting non-HTTPS origins", () => {
    expect(mediaCdnUrl("https://img.berryon.ai/", "generation-results/a/b/0")).toBe(
      "https://img.berryon.ai/generation-results/a/b/0",
    );
    expect(() => mediaCdnUrl("http://img.berryon.ai", "generation-results/a/b/0")).toThrow(
      "HTTPS origin",
    );
  });
});
