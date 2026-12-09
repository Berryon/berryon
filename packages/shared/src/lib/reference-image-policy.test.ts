import { describe, expect, it } from "vitest";
import {
  getReferenceImageIssue,
  getReferenceImagePreparationSpec,
  IMAGE_REFERENCE_MAX_DIMENSION,
  needsReferenceImagePreparation,
  REFERENCE_IMAGE_MAX_INPUT_BYTES,
  REFERENCE_IMAGE_TARGET_MAX_BYTES,
  VIDEO_REFERENCE_MAX_DIMENSION,
} from "./reference-image-policy";

describe("reference-image-policy", () => {
  describe("getReferenceImageIssue", () => {
    it("accepts normal and high-resolution JPEG/PNG/WebP/AVIF inputs below hard ceilings", () => {
      expect(
        getReferenceImageIssue({
          width: 7498,
          height: 6031,
          fileSize: 18_130_690,
          mimeType: "image/jpeg",
        }),
      ).toBeNull();
      expect(
        getReferenceImageIssue({
          width: 2048,
          height: 2048,
          fileSize: 2_000_000,
          mimeType: "image/avif",
        }),
      ).toBeNull();
    });

    it("rejects animated GIFs and non-image MIME types", () => {
      expect(
        getReferenceImageIssue({
          width: 512,
          height: 512,
          fileSize: 100_000,
          mimeType: "image/gif",
        }),
      ).toMatchObject({ code: "INVALID_REFERENCE_IMAGE" });
    });

    it("rejects files over the byte ceiling or 100 MP decompression limit", () => {
      expect(
        getReferenceImageIssue({
          width: 4000,
          height: 3000,
          fileSize: REFERENCE_IMAGE_MAX_INPUT_BYTES + 1,
          mimeType: "image/jpeg",
        }),
      ).toMatchObject({ code: "REFERENCE_IMAGE_TOO_LARGE" });

      expect(
        getReferenceImageIssue({
          width: 12000,
          height: 9000,
          fileSize: 5_000_000,
          mimeType: "image/jpeg",
        }),
      ).toMatchObject({ code: "REFERENCE_IMAGE_TOO_LARGE" });
    });

    it("honors model-specific byte ceilings such as Kling Long Image", () => {
      expect(
        getReferenceImageIssue(
          {
            width: 3000,
            height: 3000,
            fileSize: 25 * 1024 * 1024,
            mimeType: "image/jpeg",
          },
          { maxInputBytes: 30 * 1024 * 1024 },
        ),
      ).toBeNull();
    });
  });

  describe("needsReferenceImagePreparation", () => {
    it("passes compliant JPEG/PNG/WebP image references through without preprocessing", () => {
      expect(
        needsReferenceImagePreparation(
          {
            width: 2048,
            height: 1536,
            fileSize: 3_500_000,
            mimeType: "image/jpeg",
          },
          "image",
        ),
      ).toBe(false);
      expect(
        needsReferenceImagePreparation(
          {
            width: IMAGE_REFERENCE_MAX_DIMENSION,
            height: IMAGE_REFERENCE_MAX_DIMENSION,
            fileSize: REFERENCE_IMAGE_TARGET_MAX_BYTES,
            mimeType: "image/png",
          },
          "image",
        ),
      ).toBe(false);
    });

    it("flags the 7498x6031 (45.2MP, 17.3MiB) reference image for preprocessing", () => {
      expect(
        needsReferenceImagePreparation(
          {
            width: 7498,
            height: 6031,
            fileSize: 18_130_690,
            mimeType: "image/jpeg",
          },
          "image",
        ),
      ).toBe(true);
    });

    it("flags files exceeding 10 MiB, AVIF inputs, or missing dimensions", () => {
      expect(
        needsReferenceImagePreparation(
          {
            width: 2000,
            height: 2000,
            fileSize: REFERENCE_IMAGE_TARGET_MAX_BYTES + 1,
            mimeType: "image/png",
          },
          "image",
        ),
      ).toBe(true);
      expect(
        needsReferenceImagePreparation(
          {
            width: 1024,
            height: 1024,
            fileSize: 500_000,
            mimeType: "image/avif",
          },
          "image",
        ),
      ).toBe(true);
      expect(needsReferenceImagePreparation({}, "image")).toBe(true);
    });

    it("applies the tighter 2048px cap to video references", () => {
      expect(
        needsReferenceImagePreparation(
          {
            width: VIDEO_REFERENCE_MAX_DIMENSION,
            height: 1080,
            fileSize: 2_000_000,
            mimeType: "image/jpeg",
          },
          "video",
        ),
      ).toBe(false);
      expect(
        needsReferenceImagePreparation(
          {
            width: 3000,
            height: 2000,
            fileSize: 2_000_000,
            mimeType: "image/jpeg",
          },
          "video",
        ),
      ).toBe(true);
      expect(getReferenceImagePreparationSpec("video").resizeMaxDimension).toBe(2048);
      expect(getReferenceImagePreparationSpec("image").resizeMaxDimension).toBe(4096);
    });
  });
});
