import { describe, expect, it } from "vitest";
import {
  FAL_NANO_BANANA_2_ENDPOINT,
  buildNanoBanana2Submission,
  parseFalImageResult,
  parseFalQueueStatus,
  parseFalSubmissionResponse,
} from "./fal-nano-banana";

describe("nano-banana-2 provider contract", () => {
  it("builds the reviewed text-to-image input", () => {
    expect(
      buildNanoBanana2Submission({
        prompt: "A ceramic cup",
        aspectRatio: "4:5",
        imageSize: "2K",
        numberOfImages: 2,
      }),
    ).toEqual({
      endpoint: FAL_NANO_BANANA_2_ENDPOINT,
      input: {
        prompt: "A ceramic cup",
        num_images: 2,
        aspect_ratio: "4:5",
        resolution: "2K",
        output_format: "png",
        limit_generations: true,
      },
    });
  });

  it("rejects reference-image requests from the first canary slice", () => {
    expect(() =>
      buildNanoBanana2Submission({
        prompt: "Edit this",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        referenceImages: ["https://example.com/input.png"],
      }),
    ).toThrow("text-to-image only");
  });

  it("parses submit, status, and image result payloads", () => {
    expect(parseFalSubmissionResponse({ request_id: "fal-request-1" })).toEqual({
      providerRequestId: "fal-request-1",
    });
    expect(parseFalQueueStatus({ status: "IN_PROGRESS" })).toBe("in_progress");
    expect(
      parseFalImageResult({
        data: {
          images: [
            {
              url: "https://v3.fal.media/output.png",
              content_type: "image/png",
              width: 1024,
              height: 1280,
            },
          ],
        },
      }),
    ).toEqual([
      {
        sourceUrl: "https://v3.fal.media/output.png",
        contentType: "image/png",
        width: 1024,
        height: 1280,
        index: 0,
      },
    ]);
  });

  it("fails closed on malformed provider payloads", () => {
    expect(() => parseFalSubmissionResponse({})).toThrow("request_id");
    expect(() => parseFalQueueStatus({ status: "FAILED" })).toThrow("unknown status");
    expect(() => parseFalImageResult({ data: { images: [] } })).toThrow("at least one image");
  });
});
