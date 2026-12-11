import { describe, expect, it } from "vitest";
import {
  buildRequestPayload,
  getMicroUsdToReserve,
  getProviderModel,
  type SubmitGenerationRequest,
} from "./generation-task-pricing";

const expandRequest: SubmitGenerationRequest = {
  type: "image_expand",
  request: {
    projectId: "project-1",
    imageData: "https://example.com/source.png",
    sourceWidth: 1024,
    sourceHeight: 768,
    targetWidth: 1365,
    targetHeight: 768,
    offsetX: 170,
    offsetY: 0,
  },
};

describe("getProviderModel — image expand", () => {
  it("marks the source for Workflow media preparation", () => {
    expect(buildRequestPayload(expandRequest)).toMatchObject({
      operation: "expand",
      inputPreparation: "media-v1",
      payload: expandRequest.request,
    });
  });

  it("records the fixed product default outpaint model", () => {
    expect(getProviderModel(expandRequest)).toBe("fal-ai/flux-2-pro/outpaint");
  });

  it("reserves the Flux 2 Pro Outpaint list price from output size", async () => {
    await expect(getMicroUsdToReserve(expandRequest)).resolves.toBe(36_000);
    await expect(
      getMicroUsdToReserve({
        ...expandRequest,
        request: {
          ...expandRequest.request,
          targetWidth: 1920,
          targetHeight: 1080,
        },
      }),
    ).resolves.toBe(54_000);
  });
});

describe("getProviderModel — image decompose", () => {
  it("uses the APIMart-owned Nano Banana 3 model identity by default", () => {
    expect(
      getProviderModel({
        type: "image_decompose",
        request: {
          projectId: "00000000-0000-4000-8000-000000000001",
          imageUrl: "https://img.berryon.ai/source.png",
          mode: "fast",
        },
      }),
    ).toBe("nano-banana-3");
  });
});
