import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  isValidNanoBanana3MaskAspectRatio,
  NANO_BANANA_3_MODEL_ID,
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
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { assertProviderRequest } from "./generation-provider-validation";
import { getRetryCapability } from "./generation-task-media-inputs";
import { probeImageDimensions } from "./generation-task-pricing";
import {
  assertCanExecuteGenerationTaskProvider,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";
import {
  getGenerationTaskProvider,
  type ProviderAvailabilityService,
} from "./image-provider-routing";

type StoredGenerationTask = Pick<
  typeof generationTasks.$inferSelect,
  "providerModel" | "requestPayload" | "type"
>;

export async function prepareStoredGenerationTaskSubmission(input: {
  task: StoredGenerationTask;
  aiService: ProviderAvailabilityService;
  providerOverride?: AIProvider;
}) {
  const { task } = input;
  if (task.type === "video_generate") {
    assertVideoGenerationParameters(extractVideoTaskPayload(task.requestPayload).payload);
  }
  const imageRequest = (() => {
    if (task.type !== "image_generate") return undefined;
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "generate") {
      assertImageGenerationParameters(
        tagged.payload,
        readGenerationExecutionSpec(task.requestPayload),
      );
      assertMidjourneyPromptLength(tagged.payload);
    }
    return tagged.operation === "generate" ? tagged.payload : undefined;
  })();
  const { taskType } = getRetryCapability(task);
  const routed = getGenerationTaskProvider({
    taskType,
    providerModel: task.providerModel,
    request: imageRequest,
  });
  const provider = input.providerOverride ?? routed.provider;

  assertCanExecuteGenerationTaskProvider(input.aiService, {
    provider,
    taskType,
    registeredProvider: routed.registeredProvider,
    providerModel: task.providerModel,
  });

  if (imageRequest) {
    assertProviderRequest({ type: "image_generate", request: imageRequest }, provider);
  } else if (task.type === "video_generate") {
    assertProviderRequest(
      { type: task.type, request: extractVideoTaskPayload(task.requestPayload).payload },
      provider,
    );
  } else if (task.type === "video_edit") {
    assertProviderRequest(
      { type: task.type, request: extractVideoEditTaskPayload(task.requestPayload).payload },
      provider,
    );
  }

  return {
    provider,
    microUsdToReserve: await quoteStoredGenerationTaskMicroUsd(task),
  };
}

async function quoteStoredGenerationTaskMicroUsd(task: StoredGenerationTask) {
  if (task.type === "video_generate") {
    const request = extractVideoTaskPayload(task.requestPayload).payload;
    return quoteVideoMicroUsd({
      modelId: request.model,
      duration: request.duration,
      resolution: request.resolution,
      referenceVideoSeconds: request.referenceVideoSeconds,
    }).microUsd;
  }

  if (task.type === "video_edit") {
    const request = extractVideoEditTaskPayload(task.requestPayload).payload;
    return quoteVideoEditMicroUsd({
      duration: request.inputDuration,
      resolution: request.resolution,
    }).microUsd;
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return quoteImageMicroUsd({
      modelId: tagged.payload.model,
      imageSize: tagged.payload.imageSize,
      numberOfImages: tagged.payload.numberOfImages,
      referenceImageCount: tagged.payload.referenceImages?.length ?? 0,
      quality: tagged.payload.quality,
      aspectRatio: tagged.payload.aspectRatio,
      width: tagged.payload.width,
      height: tagged.payload.height,
      outputFormat: tagged.payload.outputFormat,
      frameCount: tagged.payload.frameCount,
      editableSvg: tagged.payload.editableSvg,
      longImage: tagged.payload.longImage,
    }).microUsd;
  }
  if (tagged.operation === "upscale") {
    if (
      tagged.payload.engine === NANO_BANANA_3_MODEL_ID ||
      task.providerModel === NANO_BANANA_3_MODEL_ID
    ) {
      return quoteNanoBanana3UpscaleMicroUsd({
        targetResolution: tagged.payload.targetResolution ?? "4K",
      }).microUsd;
    }
    const dimensions = await probeImageDimensions(tagged.payload.imageData);
    return quoteUpscaleMicroUsd({
      inputWidth: dimensions.width,
      inputHeight: dimensions.height,
      factor: tagged.payload.upscaleFactor,
    }).microUsd;
  }
  if (tagged.operation === "decompose") {
    if (task.providerModel === "bria-ad-delayer") {
      return quoteFixedOperationMicroUsd("image-bria-delayer").microUsd;
    }
    if (task.providerModel === NANO_BANANA_3_MODEL_ID) {
      return quoteNanoBanana3DecomposeMicroUsd({ mode: tagged.payload.mode }).microUsd;
    }
    return quoteLayerizeMicroUsd({ mode: tagged.payload.mode }).microUsd;
  }
  if (tagged.operation === "expand") {
    return quoteExpandMicroUsd({
      targetWidth: tagged.payload.targetWidth,
      targetHeight: tagged.payload.targetHeight,
    }).microUsd;
  }
  if (tagged.operation === "inpaint") {
    if (task.providerModel === NANO_BANANA_3_MODEL_ID) {
      const dimensions = await probeImageDimensions(tagged.payload.imageData);
      if (!isValidNanoBanana3MaskAspectRatio(dimensions.width, dimensions.height)) {
        throw new GenerationTaskSubmissionError(
          "Nano Banana 3 masked editing supports aspect ratios between 1:8 and 8:1",
          400,
          "INVALID_INPAINT_DIMENSIONS",
        );
      }
      return quoteNanoBanana3InpaintMicroUsd({
        inputWidth: dimensions.width,
        inputHeight: dimensions.height,
        extraReferenceCount: tagged.payload.referenceImages?.length ?? 0,
      }).microUsd;
    }
    return quoteFixedOperationMicroUsd("image-edit").microUsd;
  }
  if (tagged.operation === "vectorize") {
    return quoteFixedOperationMicroUsd("image-vectorize").microUsd;
  }
  return quoteFixedOperationMicroUsd("background-remove").microUsd;
}
