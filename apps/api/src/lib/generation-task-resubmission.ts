import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  type EditVideo,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  LAYERIZE_USER_CREDIT_CAP,
  type PlanTier,
  quoteExpandCredits,
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteLayerizeCredits,
  quoteUpscaleCredits,
  quoteVideoCredits,
  quoteVideoEditCredits,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { probeImageDimensions } from "./generation-task-pricing";
import {
  assertCanExecuteGenerationTaskProvider,
  assertCanUseGenerationTaskModel,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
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
  effectiveTier: PlanTier;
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
  const routed = getGenerationTaskProvider({
    taskType: task.type,
    providerModel: task.providerModel,
    request: imageRequest,
  });
  const provider = input.providerOverride ?? routed.provider;

  assertCanExecuteGenerationTaskProvider(input.aiService, {
    provider,
    registeredProvider: routed.registeredProvider,
    providerModel: task.providerModel,
  });
  assertCanUseGenerationTaskModel({
    effectiveTier: input.effectiveTier,
    providerModel: task.providerModel,
  });

  return {
    provider,
    creditsToReserve: await quoteStoredGenerationTaskCredits(task),
  };
}

async function quoteStoredGenerationTaskCredits(task: StoredGenerationTask) {
  if (task.type === "video_generate") {
    const request = extractVideoTaskPayload(task.requestPayload).payload;
    return quoteVideoCredits({
      modelId: request.model,
      duration: request.duration,
      resolution: request.resolution,
    }).finalCredits;
  }

  if (task.type === "video_edit") {
    const request = task.requestPayload as EditVideo;
    return quoteVideoEditCredits({
      duration: request.inputDuration,
      resolution: request.resolution,
    }).finalCredits;
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return quoteImageCredits({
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
      longImage: tagged.payload.longImage,
    }).finalCredits;
  }
  if (tagged.operation === "upscale") {
    const dimensions = await probeImageDimensions(tagged.payload.imageData);
    return quoteUpscaleCredits({
      inputWidth: dimensions.width,
      inputHeight: dimensions.height,
      factor: tagged.payload.upscaleFactor,
    }).finalCredits;
  }
  if (tagged.operation === "decompose") {
    if (task.providerModel === "bria-ad-delayer") {
      return quoteFixedOperationCredits("image-bria-delayer").finalCredits;
    }
    return tagged.metadata?.layerizeBilling?.complimentary
      ? 0
      : Math.min(
          quoteLayerizeCredits({ mode: tagged.payload.mode }).finalCredits,
          LAYERIZE_USER_CREDIT_CAP,
        );
  }
  if (tagged.operation === "expand") {
    return quoteExpandCredits({
      targetWidth: tagged.payload.targetWidth,
      targetHeight: tagged.payload.targetHeight,
    }).finalCredits;
  }
  return quoteFixedOperationCredits(
    tagged.operation === "inpaint" ? "image-edit" : "background-remove",
  ).finalCredits;
}
