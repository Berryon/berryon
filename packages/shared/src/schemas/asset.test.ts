import { describe, expect, it } from "vitest";
import { confirmVideoUploadSchema, presignVideoUploadSchema } from "./ai-video";
import {
  ALLOWED_ASSET_MEDIA_TYPES,
  ALLOWED_AUDIO_TYPES,
  ASSET_TYPES,
  assetConfirmSchema,
  MAX_ASSET_AUDIO_SIZE,
} from "./asset";

const base = {
  key: "assets/user/file.mp3",
  filename: "voice.mp3",
  fileSize: 1024,
};

describe("audio asset contract", () => {
  it("accepts audio mime types and exposes them in the asset media list", () => {
    for (const contentType of ALLOWED_AUDIO_TYPES) {
      expect(ALLOWED_ASSET_MEDIA_TYPES).toContain(contentType);
      const parsed = assetConfirmSchema.safeParse({ ...base, contentType, duration: 3 });
      expect(parsed.success).toBe(true);
    }
    expect(ASSET_TYPES).toContain("audio");
    expect(MAX_ASSET_AUDIO_SIZE).toBeGreaterThan(0);
  });

  it("rejects unknown audio types (size limits are enforced by the presign route)", () => {
    expect(assetConfirmSchema.safeParse({ ...base, contentType: "audio/flac" }).success).toBe(
      false,
    );
    expect(MAX_ASSET_AUDIO_SIZE).toBe(30 * 1024 * 1024);
  });

  it("keeps image and video uploads requiring width and height", () => {
    for (const contentType of ["image/png", "video/mp4"] as const) {
      expect(assetConfirmSchema.safeParse({ ...base, contentType }).success).toBe(false);
      expect(
        assetConfirmSchema.safeParse({ ...base, contentType, width: 1280, height: 720 }).success,
      ).toBe(true);
    }
  });
});

describe("direct upload limits", () => {
  it("keeps the video boundary identical on both direct upload paths", () => {
    const input = {
      ...base,
      projectId: "00000000-0000-4000-8000-000000000001",
      contentType: "video/mp4",
      width: 1920,
      height: 1080,
      duration: 120,
      fileSize: 100 * 1024 * 1024,
    };
    for (const schema of [presignVideoUploadSchema, confirmVideoUploadSchema, assetConfirmSchema]) {
      expect(schema.safeParse(input).success).toBe(true);
      expect(schema.safeParse({ ...input, fileSize: input.fileSize + 1 }).success).toBe(false);
    }
  });
});
