import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  NANO_BANANA_3_MODEL_ID,
  quoteFixedOperationMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { assertProviderRequest } from "./generation-provider-validation";
import { getRetryCapability } from "./generation-task-media-inputs";
import {
  getMicroUsdToReserve,
  quoteVideoReservation,
  type UpscaleImageTaskRequest,
} from "./generation-task-pricing";
import {
  assertCanExecuteGenerationTaskProvider,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
} from "./generation-task-service-helpers";
import {
  getGenerationTaskProvider,
  type ProviderAvailabilityService,
} from "./image-provider-routing";
import { refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { isSelfHostMode } from "./self-host-mode";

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

  if (task.type === "video_generate") {
    if (!isSelfHostMode()) await refreshPricingTariffsIfStale();
    return {
      provider,
      ...quoteVideoReservation(extractVideoTaskPayload(task.requestPayload).payload),
    };
  }
  return {
    provider,
    microUsdToReserve: await quoteStoredGenerationTaskMicroUsd(task),
  };
}

async function quoteStoredGenerationTaskMicroUsd(task: StoredGenerationTask) {
  if (!isSelfHostMode()) await refreshPricingTariffsIfStale();
  if (task.type === "video_edit") {
    return getMicroUsdToReserve({
      type: task.type,
      request: extractVideoEditTaskPayload(task.requestPayload).payload,
    });
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return getMicroUsdToReserve({ type: "image_generate", request: tagged.payload });
  }
  if (tagged.operation === "upscale") {
    const request: UpscaleImageTaskRequest =
      task.providerModel === NANO_BANANA_3_MODEL_ID
        ? { ...tagged.payload, engine: NANO_BANANA_3_MODEL_ID }
        : tagged.payload;
    return getMicroUsdToReserve({ type: "image_upscale", request });
  }
  if (tagged.operation === "inpaint" && task.providerModel === NANO_BANANA_3_MODEL_ID) {
    return getMicroUsdToReserve({ type: "image_inpaint", request: tagged.payload });
  }
  if (tagged.operation === "expand") {
    return getMicroUsdToReserve({ type: "image_expand", request: tagged.payload });
  }
  if (isSelfHostMode()) return 0;
  if (tagged.operation === "decompose") {
    if (task.providerModel === "bria-ad-delayer") {
      return quoteFixedOperationMicroUsd("image-bria-delayer").microUsd;
    }
    if (task.providerModel === NANO_BANANA_3_MODEL_ID) {
      return quoteNanoBanana3DecomposeMicroUsd({ mode: tagged.payload.mode }).microUsd;
    }
    return quoteLayerizeMicroUsd({ mode: tagged.payload.mode }).microUsd;
  }
  if (tagged.operation === "inpaint") {
    return quoteFixedOperationMicroUsd("image-edit").microUsd;
  }
  if (tagged.operation === "vectorize") {
    return quoteFixedOperationMicroUsd("image-vectorize").microUsd;
  }
  return quoteFixedOperationMicroUsd("background-remove").microUsd;
}
