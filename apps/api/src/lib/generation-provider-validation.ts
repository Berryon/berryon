import { buildFalOrdinaryImageSubmission } from "@repo/generation-core";
import { type AIProvider, isCatalogVideoModelId, type PricingTariffSnapshot } from "@repo/shared";
import { getApimartImageRequestError } from "./apimart-image-model-configs";
import { buildApimartVideoGenerationBody } from "./apimart-video-request";
import { assertFalVideoEditRequest, assertFalVideoRequest } from "./fal-video-request";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import {
  assertImageGenerationParameters,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";

export function assertProviderRequest(
  input: SubmitGenerationRequest,
  provider: AIProvider,
  options: { tariffs?: PricingTariffSnapshot | null } = {},
): void {
  if (input.type === "image_generate" && input.request.model === "seedream-5-lite") {
    assertImageGenerationParameters(input.request, null, provider);
  }
  try {
    if (input.type === "image_generate") {
      if (provider === "fal") {
        buildFalOrdinaryImageSubmission(input.request);
      } else {
        const error = getApimartImageRequestError(input.request);
        if (error) throw new Error(error);
      }
    } else if (provider === "fal" && input.type === "video_generate") {
      assertFalVideoRequest(input.request);
    } else if (provider === "fal" && input.type === "video_edit") {
      assertFalVideoEditRequest(input.request);
    } else if (
      provider === "apimart" &&
      input.type === "video_generate" &&
      isCatalogVideoModelId(input.request.model)
    ) {
      buildApimartVideoGenerationBody(
        input.request,
        {
          referenceImageUrls: input.request.referenceImages,
          referenceAssets: input.request.referenceAssets,
          startImageUrl: input.request.startImage,
          endImageUrl: input.request.endImage,
        },
        { ...options, ignoreExecutionSpec: true },
      );
    }
  } catch (error) {
    throw new GenerationTaskSubmissionError(
      error instanceof Error ? error.message : "Invalid provider request",
      400,
      input.type === "image_generate" ? "INVALID_IMAGE_PARAMETERS" : "INVALID_VIDEO_PARAMETERS",
    );
  }
}
