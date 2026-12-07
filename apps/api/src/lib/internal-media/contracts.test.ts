import { describe, expect, it } from "vitest";
import {
  imageOutputSchema,
  logoPreviewRequestSchema,
  materializeMetadataSchema,
  materializeRequestSchema,
  reviewPreviewRequestSchema,
} from "./contracts";

describe("internal-media contracts", () => {
  it("validates materialize image and video outputs and rejects invalid logo combinations", () => {
    const valid = materializeRequestSchema.parse({
      taskId: "task_1",
      attemptId: "attempt_1",
      outputs: [
        { mediaType: "image", index: 0, sourceUrl: "https://cdn.berryon.ai/a.png" },
        { mediaType: "video", index: 1, sourceUrl: "https://cdn.berryon.ai/b.mp4" },
      ],
    });
    expect(valid.purpose).toBe("result");
    expect(valid.outputs).toHaveLength(2);

    expect(
      imageOutputSchema.safeParse({
        mediaType: "image",
        index: 0,
        sourceUrl: "https://cdn.berryon.ai/base.png",
        imageFormat: "logo-png",
      }).success,
    ).toBe(false);

    expect(
      imageOutputSchema.safeParse({
        mediaType: "image",
        index: 0,
      }).success,
    ).toBe(false);
  });

  it("validates review preview, logo preview, and strict metadata schemas", () => {
    expect(
      reviewPreviewRequestSchema.parse({
        sourceUrl: "https://cdn.berryon.ai/a.png",
        deadlineAt: Date.now() + 5_000,
      }).sourceUrl,
    ).toBe("https://cdn.berryon.ai/a.png");

    expect(
      logoPreviewRequestSchema.parse({
        sourceUrl: "https://cdn.berryon.ai/base.png",
        deadlineAt: Date.now() + 5_000,
      }).sourceUrl,
    ).toBe("https://cdn.berryon.ai/base.png");

    expect(
      materializeMetadataSchema.safeParse({
        mediaType: "image",
        mimeType: "image/png",
        width: 100,
        height: 100,
        extra: true,
      }).success,
    ).toBe(false);
  });
});
