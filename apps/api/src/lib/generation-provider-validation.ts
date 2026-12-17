import { buildFalOrdinaryImageSubmission } from "@repo/generation-core";
import type { AIProvider } from "@repo/shared";
import { getApimartImageRequestError } from "./apimart-image-model-configs";
import { assertFalVideoEditRequest, assertFalVideoRequest } from "./fal-video-request";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import {
  assertImageGenerationParameters,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";

export function assertProviderRequest(input: SubmitGenerationRequest, provider: AIProvider): void {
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
    }
  } catch (error) {
    throw new GenerationTaskSubmissionError(
      error instanceof Error ? error.message : "Invalid provider request",
      400,
      input.type === "image_generate" ? "INVALID_IMAGE_PARAMETERS" : "INVALID_VIDEO_PARAMETERS",
    );
  }
}
