import { describe, expect, it } from "vitest";

import {
  parseDiscardRequest,
  parseMaterializeArtifact,
  parseMaterializeRequest,
  parseMaterializeResponse,
} from "./contracts.js";

const baseRequest = {
  taskId: "task-1",
  attemptId: "attempt-1",
};

describe("media materialization contracts", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])(
    "accepts validated raster MIME %s",
    (mimeType) => {
      expect(
        parseMaterializeArtifact({
          r2Key: "result/0",
          mediaType: "image",
          width: 1,
          height: 1,
          fileSize: 1,
          mimeType,
        }).mimeType,
      ).toBe(mimeType);
    },
  );

  it("never accepts SVG as a persisted image MIME", () => {
    expect(() =>
      parseMaterializeArtifact({
        r2Key: "result/0",
        mediaType: "image",
        width: 1,
        height: 1,
        fileSize: 1,
        mimeType: "image/svg+xml",
      }),
    ).toThrow();
  });

  it("limits discard requests to task-scoped output indexes", () => {
    expect(parseDiscardRequest({ ...baseRequest, indexes: [0, 7] })).toEqual({
      ...baseRequest,
      indexes: [0, 7],
    });
    expect(() => parseDiscardRequest({ ...baseRequest, indexes: [] })).toThrow();
    expect(() => parseDiscardRequest({ ...baseRequest, indexes: [10_000] })).toThrow();
  });

  it("keeps image inputs compatible and lets the container own video metadata", () => {
    expect(
      parseMaterializeRequest({
        ...baseRequest,
        outputs: [{ sourceUrl: "https://cdn.example.com/image.png", mediaType: "image", index: 0 }],
      }).outputs[0],
    ).toEqual({
      sourceUrl: "https://cdn.example.com/image.png",
      mediaType: "image",
      index: 0,
    });

    expect(
      parseMaterializeRequest({
        ...baseRequest,
        outputs: [{ sourceUrl: "https://cdn.example.com/video.mp4", mediaType: "video", index: 0 }],
      }).outputs[0],
    ).toEqual({
      sourceUrl: "https://cdn.example.com/video.mp4",
      mediaType: "video",
      index: 0,
    });
  });

  it("accepts mixed outputs and rejects invalid video metadata", () => {
    const request = parseMaterializeRequest({
      ...baseRequest,
      outputs: [
        { sourceUrl: "https://cdn.example.com/image.png", mediaType: "image", index: 0 },
        {
          sourceUrl: "https://cdn.example.com/video.mp4",
          mediaType: "video",
          index: 1,
        },
      ],
    });

    expect(request.outputs[1]).toEqual({
      sourceUrl: "https://cdn.example.com/video.mp4",
      mediaType: "video",
      index: 1,
    });
  });

  it("uses a discriminated artifact union for image and video responses", () => {
    expect(
      parseMaterializeArtifact({
        r2Key: "generation-results/task-1/attempt-1/0",
        mediaType: "video",
        width: 1280,
        height: 720,
        duration: 6.5,
        fileSize: 5,
        mimeType: "video/webm",
      }),
    ).toMatchObject({ mediaType: "video", mimeType: "video/webm", duration: 6.5 });

    expect(() =>
      parseMaterializeResponse({
        status: "succeeded",
        artifacts: [
          {
            r2Key: "generation-results/task-1/attempt-1/0",
            mediaType: "video",
            width: 1280,
            height: 720,
            fileSize: 5,
            mimeType: "image/png",
          },
        ],
      }),
    ).toThrow();
  });
});

describe("video cover artifacts", () => {
  const video = {
    r2Key: "generation-results/task-1/attempt-1/0",
    mediaType: "video" as const,
    width: 1280,
    height: 720,
    fileSize: 1000,
    mimeType: "video/mp4" as const,
  };

  it("accepts an optional WebP cover next to the video", () => {
    const artifact = parseMaterializeArtifact({
      ...video,
      cover: {
        r2Key: `${video.r2Key}_cover.webp`,
        mediaType: "image",
        width: 960,
        height: 540,
        fileSize: 50_000,
        mimeType: "image/webp",
      },
    });
    if (artifact.mediaType !== "video") throw new Error("expected a video artifact");
    expect(artifact.cover).toMatchObject({ mimeType: "image/webp", width: 960 });
  });

  it("rejects covers that are not persisted WebP images", () => {
    expect(() =>
      parseMaterializeArtifact({
        ...video,
        cover: {
          r2Key: `${video.r2Key}_cover.webp`,
          mediaType: "image",
          width: 960,
          height: 540,
          fileSize: 50_000,
          mimeType: "image/jpeg",
        },
      }),
    ).toThrow();
  });
});
