import {
  generateVideoSchema,
  quoteVideoMicroUsd,
  VIDEO_MODEL_PRICING_MAP,
  VIDEO_MODELS,
  videoResolutionSchema,
} from "@repo/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApimartVideoGenerationBody } from "../apimart-video-request";
import { getMicroUsdToReserve } from "../generation-task-pricing";
import { assertVideoGenerationParameters } from "../generation-task-service-helpers";

const models = Object.values(VIDEO_MODELS).filter(
  (model) => model.provider === "apimart" && VIDEO_MODEL_PRICING_MAP[model.id],
);

describe("video generation with no resolution selected", () => {
  beforeEach(() => {
    vi.stubEnv("SELF_HOST_MODE", "false");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(models)("quotes and reserves the resolution sent to APIMart for $id", async (model) => {
    for (const duration of model.supportedDurations) {
      const request = generateVideoSchema.parse({
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "Snowfall over a mountain",
        model: model.id,
        duration,
      });
      assertVideoGenerationParameters(request);
      const body = buildApimartVideoGenerationBody(request);
      const resolution = videoResolutionSchema.optional().parse(body.resolution?.toLowerCase());
      const input = { modelId: request.model, duration };
      const actual = quoteVideoMicroUsd({ ...input, resolution });
      expect(quoteVideoMicroUsd(input)).toEqual(actual);
      await expect(getMicroUsdToReserve({ type: "video_generate", request })).resolves.toBe(
        actual.microUsd,
      );
    }
  });
});
