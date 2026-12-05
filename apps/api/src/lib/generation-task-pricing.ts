/**
 * Pricing + payload helpers for generation tasks.
 *
 * Split out of generation-task-service.ts to keep that file under the 500-line
 * limit enforced by scripts/check-file-lines.ts. No business-logic changes —
 * just a physical split.
 */

import type {
  CreditRecordType,
  DecomposeImageRequest,
  DecomposeImageTaskPayload,
  EditVideo,
  ExpandImageTaskPayload,
  GenerateImage,
  GenerateVideoTaskRequest,
  GenerationTaskMetadata,
  InpaintImage,
  RemoveBackgroundTaskPayload,
  TaggedImageTaskPayload,
  TaggedVideoGeneratePayload,
  UpscaleImageTaskPayload,
} from "@repo/shared";
import {
  getImageModelConfig,
  LAYERIZE_USER_CREDIT_CAP,
  quoteExpandCredits,
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteLayerizeCredits,
  quoteUpscaleCredits,
  quoteVideoCredits,
  quoteVideoEditCredits,
  resolveImageOutputCount,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { getDefaultExpandModelId } from "./expand-model";
import { readVerifiedImageDimensions } from "./media-resource-access";

// Provider model IDs for upscale / bg-remove / decompose. These don't come from
// the user's request — the route has no choice — so they're hard-coded here.
export const UPSCALE_PROVIDER_MODEL = "fal-ai/seedvr/upscale/image";
export const INPAINT_PROVIDER_MODEL = "gpt-image-2-official";
export const BG_REMOVE_PROVIDER_MODEL = "bria-rmbg-2.0";
export const DEFAULT_DECOMPOSE_PROVIDER_MODEL = "seedream-5-pro";
export const BRIA_DECOMPOSE_PROVIDER_MODEL = "bria-ad-delayer";
export const EXPAND_MODEL_ID = getDefaultExpandModelId();

export type SubmitGenerationTaskType =
  | "image_generate"
  | "video_edit"
  | "video_generate"
  | "image_upscale"
  | "image_background_remove"
  | "image_decompose"
  | "image_expand"
  | "image_inpaint";

export type GenerateImageTaskRequest = Omit<GenerateImage, "projectId"> & {
  projectId?: string;
};
export type UpscaleImageTaskRequest = UpscaleImageTaskPayload;
export type RemoveBackgroundTaskRequest = RemoveBackgroundTaskPayload;
export type ExpandImageTaskRequest = ExpandImageTaskPayload;

export type SubmitGenerationRequest =
  | { type: "image_inpaint"; request: InpaintImage; metadata?: GenerationTaskMetadata }
  | { type: "image_generate"; request: GenerateImageTaskRequest; metadata?: GenerationTaskMetadata }
  | { type: "video_edit"; request: EditVideo; metadata?: GenerationTaskMetadata }
  | { type: "video_generate"; request: GenerateVideoTaskRequest; metadata?: GenerationTaskMetadata }
  | { type: "image_upscale"; request: UpscaleImageTaskRequest; metadata?: GenerationTaskMetadata }
  | {
      type: "image_background_remove";
      request: RemoveBackgroundTaskRequest;
      metadata?: GenerationTaskMetadata;
    }
  | { type: "image_expand"; request: ExpandImageTaskRequest; metadata?: GenerationTaskMetadata }
  | {
      type: "image_decompose";
      request: DecomposeImageRequest | DecomposeImageTaskPayload;
      metadata?: GenerationTaskMetadata;
    };

export function getCreditRecordType(type: SubmitGenerationTaskType): CreditRecordType {
  if (type === "image_decompose") return "decompose";
  if (type === "image_inpaint") return "inpaint";
  return type === "video_generate" || type === "video_edit" ? "video" : "generation";
}

export function getCreditRecordTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): CreditRecordType {
  return type === "image_generate" ? "generation" : "video";
}

export function getRefundCreditRecordTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): CreditRecordType {
  return type === "image_generate" ? "generation_refund" : "video_refund";
}

export const probeImageDimensions = readVerifiedImageDimensions;

export async function getCreditsToReserve(input: SubmitGenerationRequest): Promise<number> {
  if (input.type === "image_generate") {
    const outputCount = resolveImageOutputCount(
      getImageModelConfig(input.request.model),
      input.request.numberOfImages,
    );
    return quoteImageCredits({
      modelId: input.request.model,
      imageSize: input.request.imageSize,
      numberOfImages: outputCount,
      referenceImageCount: input.request.referenceImages?.length ?? 0,
      quality: input.request.quality,
      aspectRatio: input.request.aspectRatio,
      width: input.request.width,
      height: input.request.height,
      outputFormat: input.request.outputFormat,
      frameCount: input.request.frameCount,
      longImage: input.request.longImage,
    }).finalCredits;
  }

  if (input.type === "video_generate") {
    return quoteVideoCredits({
      modelId: input.request.model,
      duration: input.request.duration,
      resolution: input.request.resolution,
    }).finalCredits;
  }

  if (input.type === "video_edit") {
    return quoteVideoEditCredits({
      duration: input.request.inputDuration,
      resolution: input.request.resolution,
    }).finalCredits;
  }

  if (input.type === "image_upscale") {
    const dims = await probeImageDimensions(input.request.imageData);
    return quoteUpscaleCredits({
      inputWidth: dims.width,
      inputHeight: dims.height,
      factor: input.request.upscaleFactor,
    }).finalCredits;
  }

  if (input.type === "image_decompose") {
    if (input.request.model === BRIA_DECOMPOSE_PROVIDER_MODEL) {
      return quoteFixedOperationCredits("image-bria-delayer").finalCredits;
    }
    return Math.min(
      quoteLayerizeCredits({ mode: input.request.mode }).finalCredits,
      LAYERIZE_USER_CREDIT_CAP,
    );
  }

  if (input.type === "image_expand") {
    return quoteExpandCredits({
      targetWidth: input.request.targetWidth,
      targetHeight: input.request.targetHeight,
    }).finalCredits;
  }

  return quoteFixedOperationCredits(
    input.type === "image_inpaint" ? "image-edit" : "background-remove",
  ).finalCredits;
}

export function getProviderModel(input: SubmitGenerationRequest): string {
  if (
    input.type === "image_generate" ||
    input.type === "video_generate" ||
    input.type === "video_edit"
  ) {
    return input.request.model;
  }
  if (input.type === "image_upscale") {
    return UPSCALE_PROVIDER_MODEL;
  }
  if (input.type === "image_decompose") {
    return input.request.model ?? DEFAULT_DECOMPOSE_PROVIDER_MODEL;
  }
  if (input.type === "image_expand") {
    return EXPAND_MODEL_ID;
  }
  if (input.type === "image_inpaint") return INPAINT_PROVIDER_MODEL;
  return BG_REMOVE_PROVIDER_MODEL;
}

/** DB task.type is a fixed enum. Map input.type onto it. */
export function getDbTaskType(
  type: SubmitGenerationTaskType,
): (typeof generationTasks.$inferSelect)["type"] {
  if (type === "video_generate") return "video_generate";
  if (type === "video_edit") return "video_edit";
  return "image_generate";
}

/** Build the operation-tagged requestPayload written to DB. */
export function buildRequestPayload(
  input: SubmitGenerationRequest,
): TaggedImageTaskPayload | TaggedVideoGeneratePayload | GenerateVideoTaskRequest | EditVideo {
  if (input.type === "image_generate") {
    const request = {
      ...input.request,
      numberOfImages: resolveImageOutputCount(
        getImageModelConfig(input.request.model),
        input.request.numberOfImages,
      ),
    };
    return {
      operation: "generate",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: request,
    };
  }
  if (input.type === "image_inpaint") {
    return {
      operation: "inpaint",
      inputPreparation: "media-v1",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }
  if (input.type === "image_upscale") {
    return {
      operation: "upscale",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }
  if (input.type === "image_background_remove") {
    return {
      operation: "bg_remove",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }
  if (input.type === "image_decompose") {
    return {
      operation: "decompose",
      inputPreparation: "media-v1",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: {
        ...input.request,
        model: input.request.model ?? DEFAULT_DECOMPOSE_PROVIDER_MODEL,
      },
    };
  }
  if (input.type === "image_expand") {
    return {
      operation: "expand",
      inputPreparation: "media-v1",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }
  if (input.type === "video_generate" && input.metadata) {
    return {
      operation: "video_generate",
      metadata: input.metadata,
      payload: input.request,
    };
  }

  // Legacy-compatible video payloads stay unchanged when no metadata is needed.
  return input.request;
}
