import { describe, expect, it } from "vitest";
import { buildRequestPayload } from "./generation-task-pricing";

describe("generation task pricing payload helpers", () => {
  it("preserves marketing metadata on fixed-operation task payloads", () => {
    expect(
      buildRequestPayload({
        type: "image_upscale",
        metadata: {
          marketingTool: {
            toolSlug: "ai-image-upscaler",
            promptSlug: "upscale-product-photo",
          },
        },
        request: {
          imageData: "data:image/png;base64,abc123",
          upscaleFactor: "x2",
        },
      }),
    ).toEqual({
      operation: "upscale",
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x2",
      },
    });

    expect(
      buildRequestPayload({
        type: "image_background_remove",
        metadata: {
          marketingTool: {
            toolSlug: "ai-background-remover",
          },
        },
        request: {
          imageData: "data:image/png;base64,abc123",
        },
      }),
    ).toEqual({
      operation: "bg_remove",
      metadata: {
        marketingTool: {
          toolSlug: "ai-background-remover",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
      },
    });
  });
});
