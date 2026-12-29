import type {
  AngleImageTaskPayload,
  BalanceLedgerType,
  DecomposeImageRequest,
  DecomposeImageTaskPayload,
  EditVideo,
  ExpandImageTaskPayload,
  GenerateImage,
  GenerateVideoTaskRequest,
  GenerationTaskMetadata,
  InpaintImage,
  PriceQuote,
  QuoteRuntimeOptions,
  RemoveBackgroundTaskPayload,
  TaggedImageTaskPayload,
  TaggedVideoEditPayload,
  TaggedVideoGeneratePayload,
  UpscaleImageTaskPayload,
  VectorizeImageTaskPayload,
} from "@repo/shared";
import {
  ANGLE_MODEL_ID,
  angleOutputSize,
  countVideoReferenceImages,
  getImageModelConfig,
  isValidNanoBanana3MaskAspectRatio,
  MUSE_VIDEO_2_MODEL_ID,
  NANO_BANANA_3_MODEL_ID,
  NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS,
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
  quoteNanoBanana3UpscaleMicroUsd,
  quoteUpscaleMicroUsd,
  quoteVideoEditMicroUsd,
  quoteVideoMicroUsd,
  quoteVideoToolMicroUsd,
  resolveImageOutputCount,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { isDesktopCloud } from "./desktop-cloud-session";
import { getDefaultExpandModelId } from "./expand-model";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { readVerifiedImageDimensions } from "./media-resource-access";
import { refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { isSelfHostMode } from "./self-host-mode";

// Provider model IDs for upscale / bg-remove / decompose / inpaint.
export const UPSCALE_PROVIDER_MODEL = "fal-ai/seedvr/upscale/image";
export const NANO_BANANA_3_UPSCALE_PROVIDER_MODEL = NANO_BANANA_3_MODEL_ID;
export const INPAINT_PROVIDER_MODEL = NANO_BANANA_3_MODEL_ID;
export const BG_REMOVE_PROVIDER_MODEL = "bria-rmbg-2.0";
export const VECTORIZE_PROVIDER_MODEL = "fal-ai/recraft/vectorize";
export const DEFAULT_DECOMPOSE_PROVIDER_MODEL = NANO_BANANA_3_MODEL_ID;
export const SEEDREAM_DECOMPOSE_PROVIDER_MODEL = "seedream-5-pro";
export const BRIA_DECOMPOSE_PROVIDER_MODEL = "bria-ad-delayer";
export const EXPAND_MODEL_ID = getDefaultExpandModelId();

export type SubmitGenerationTaskType =
  | "image_generate"
  | "video_edit"
  | "video_generate"
  | "image_upscale"
  | "image_background_remove"
  | "image_vectorize"
  | "image_decompose"
  | "image_angle"
  | "image_expand"
  | "image_inpaint";

export type GenerateImageTaskRequest = Omit<GenerateImage, "projectId"> & {
  projectId?: string;
};
export type UpscaleImageTaskRequest = UpscaleImageTaskPayload;
export type RemoveBackgroundTaskRequest = RemoveBackgroundTaskPayload;
export type VectorizeImageTaskRequest = VectorizeImageTaskPayload;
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
  | {
      type: "image_vectorize";
      request: VectorizeImageTaskRequest;
      metadata?: GenerationTaskMetadata;
    }
  | { type: "image_angle"; request: AngleImageTaskPayload; metadata?: GenerationTaskMetadata }
  | { type: "image_expand"; request: ExpandImageTaskRequest; metadata?: GenerationTaskMetadata }
  | {
      type: "image_decompose";
      request: DecomposeImageRequest | DecomposeImageTaskPayload;
      metadata?: GenerationTaskMetadata;
    };

export function getLedgerTypeForSubmission(type: SubmitGenerationTaskType): BalanceLedgerType {
  if (type === "image_decompose") return "decompose";
  if (type === "image_inpaint") return "inpaint";
  return type === "video_generate" || type === "video_edit" ? "video" : "generation";
}

export function getLedgerTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): BalanceLedgerType {
  return type === "image_generate" ? "generation" : "video";
}

export function getRefundLedgerTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): BalanceLedgerType {
  return type === "image_generate" ? "generation_refund" : "video_refund";
}

export const probeImageDimensions = readVerifiedImageDimensions;

export async function verifiedAngleSize(imageData: string) {
  const outputSize = angleOutputSize(await probeImageDimensions(imageData));
  if (!outputSize)
    throw new GenerationTaskSubmissionError(
      "Unsupported multi-angle image dimensions",
      400,
      "INVALID_ANGLE_DIMENSIONS",
    );
  return outputSize;
}

function quoteVideoReservation(request: GenerateVideoTaskRequest, runtime: QuoteRuntimeOptions) {
  return quoteVideoMicroUsd(
    {
      modelId: request.model,
      duration: request.duration,
      resolution: request.resolution,
      referenceImageCount: countVideoReferenceImages(request),
      referenceVideoSeconds: request.referenceVideoSeconds,
    },
    runtime,
  );
}

/** Keep media constraints mandatory even when no account balance is charged. */
export async function getMicroUsdToReserve(input: SubmitGenerationRequest): Promise<number> {
  const tariffs = await refreshPricingTariffsIfStale();
  return (await getTaskQuote(input, { tariffs, nowMs: Date.now() }))?.microUsd ?? 0;
}

export async function getTaskQuote(
  input: SubmitGenerationRequest,
  runtime: QuoteRuntimeOptions,
): Promise<PriceQuote | null> {
  if (input.type === "image_angle") {
    if (!input.request.outputSize) await verifiedAngleSize(input.request.imageData);
    return isSelfHostMode() && !isDesktopCloud()
      ? null
      : quoteFixedOperationMicroUsd("image-angle", runtime);
  }
  if (input.type === "image_inpaint") {
    const dims = await probeImageDimensions(input.request.imageData);
    if (!isValidNanoBanana3MaskAspectRatio(dims.width, dims.height)) {
      throw new GenerationTaskSubmissionError(
        "Nano Banana 3 masked editing supports aspect ratios between 1:8 and 8:1",
        400,
        "INVALID_INPAINT_DIMENSIONS",
      );
    }
    if (isSelfHostMode() && !isDesktopCloud()) return null;
    return quoteNanoBanana3InpaintMicroUsd(
      {
        inputWidth: dims.width,
        inputHeight: dims.height,
        extraReferenceCount: input.request.referenceImages?.length ?? 0,
      },
      runtime,
    );
  }

  if (input.type === "image_upscale") {
    if (input.request.engine === NANO_BANANA_3_MODEL_ID) {
      const targetResolution = input.request.targetResolution ?? "4K";
      if (targetResolution === "8K") {
        const dims = await probeImageDimensions(input.request.imageData);
        if (dims.width * dims.height <= NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS) {
          throw new GenerationTaskSubmissionError(
            "Nano Banana 3 8K upscale requires an input image larger than 2,097,152 pixels",
            400,
            "INVALID_UPSCALE_DIMENSIONS",
          );
        }
      }
      if (isSelfHostMode() && !isDesktopCloud()) return null;
      return quoteNanoBanana3UpscaleMicroUsd({ targetResolution }, runtime);
    }
    const dims = await probeImageDimensions(input.request.imageData);
    if (isSelfHostMode() && !isDesktopCloud()) return null;
    return quoteUpscaleMicroUsd(
      {
        inputWidth: dims.width,
        inputHeight: dims.height,
        factor: input.request.upscaleFactor,
      },
      runtime,
    );
  }

  if (isSelfHostMode() && !isDesktopCloud()) return null;

  if (input.type === "image_generate") {
    const outputCount = resolveImageOutputCount(
      getImageModelConfig(input.request.model),
      input.request.numberOfImages,
    );
    return quoteImageMicroUsd(
      {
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
        editableSvg: input.request.editableSvg,
        longImage: input.request.longImage,
      },
      runtime,
    );
  }

  if (input.type === "video_generate") {
    return quoteVideoReservation(input.request, runtime);
  }

  if (input.type === "video_edit") {
    if ("tool" in input.request) return quoteVideoToolMicroUsd(input.request, runtime);
    return quoteVideoEditMicroUsd(
      {
        duration: input.request.inputDuration,
        resolution: input.request.resolution,
      },
      runtime,
    );
  }

  if (input.type === "image_decompose") {
    const model = input.request.model ?? DEFAULT_DECOMPOSE_PROVIDER_MODEL;
    if (model === BRIA_DECOMPOSE_PROVIDER_MODEL) {
      return quoteFixedOperationMicroUsd("image-bria-delayer", runtime);
    }
    if (model === SEEDREAM_DECOMPOSE_PROVIDER_MODEL) {
      return quoteLayerizeMicroUsd({ mode: input.request.mode }, runtime);
    }
    return quoteNanoBanana3DecomposeMicroUsd({ mode: input.request.mode }, runtime);
  }

  if (input.type === "image_expand") {
    return quoteExpandMicroUsd(
      {
        targetWidth: input.request.targetWidth,
        targetHeight: input.request.targetHeight,
      },
      runtime,
    );
  }

  if (input.type === "image_vectorize") {
    return quoteFixedOperationMicroUsd("image-vectorize", runtime);
  }

  return quoteFixedOperationMicroUsd("background-remove", runtime);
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
    return input.request.engine === NANO_BANANA_3_MODEL_ID
      ? NANO_BANANA_3_UPSCALE_PROVIDER_MODEL
      : UPSCALE_PROVIDER_MODEL;
  }
  if (input.type === "image_decompose") {
    return input.request.model ?? DEFAULT_DECOMPOSE_PROVIDER_MODEL;
  }
  if (input.type === "image_expand") {
    return EXPAND_MODEL_ID;
  }
  if (input.type === "image_angle") return ANGLE_MODEL_ID;
  if (input.type === "image_inpaint") return INPAINT_PROVIDER_MODEL;
  if (input.type === "image_vectorize") return VECTORIZE_PROVIDER_MODEL;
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
  options?: { needsInputPreparation?: boolean },
):
  | TaggedImageTaskPayload
  | TaggedVideoGeneratePayload
  | TaggedVideoEditPayload
  | GenerateVideoTaskRequest
  | EditVideo {
  const needsPrep = options?.needsInputPreparation === true;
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
      ...(needsPrep ? { inputPreparation: "media-v1" as const } : {}),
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
    const isNb3 = input.request.engine === NANO_BANANA_3_MODEL_ID;
    return {
      operation: "upscale",
      ...(isNb3 ? { inputPreparation: "media-v1" as const } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: isNb3
        ? {
            ...input.request,
            engine: NANO_BANANA_3_MODEL_ID,
            targetResolution: input.request.targetResolution ?? "4K",
          }
        : input.request,
    };
  }
  if (input.type === "image_background_remove") {
    return {
      operation: "bg_remove",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }
  if (input.type === "image_vectorize") {
    return {
      operation: "vectorize",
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
  if (input.type === "image_angle") {
    return {
      operation: "angle",
      inputPreparation: "media-v1",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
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
  if (
    input.type === "video_generate" &&
    (input.metadata || needsPrep || input.request.model === MUSE_VIDEO_2_MODEL_ID)
  ) {
    return {
      operation: "video_generate",
      ...(needsPrep ? { inputPreparation: "media-v1" as const } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }

  if (input.type === "video_edit" && (input.metadata || needsPrep)) {
    return {
      operation: "video_edit",
      ...(needsPrep ? { inputPreparation: "media-v1" as const } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      payload: input.request,
    };
  }

  // Legacy-compatible video payloads stay unchanged when no metadata is needed.
  return input.request;
}
