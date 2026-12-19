import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  getActivePricingTariffs,
  NANO_BANANA_3_MODEL_ID,
  type QuoteRuntimeOptions,
  quoteFixedOperationMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { assertProviderRequest } from "./generation-provider-validation";
import { getRetryCapability } from "./generation-task-media-inputs";
import { getTaskQuote, type UpscaleImageTaskRequest } from "./generation-task-pricing";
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
import { rateTableVersion, refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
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

  await refreshPricingTariffsIfStale();
  const nowMs = Date.now();
  const pricingVersion = rateTableVersion(nowMs);
  const quote = await quoteStoredGenerationTask(task, {
    tariffs: getActivePricingTariffs(),
    nowMs,
  });
  return { provider, microUsdToReserve: quote?.microUsd ?? 0, pricingVersion, quote };
}

async function quoteStoredGenerationTask(task: StoredGenerationTask, runtime: QuoteRuntimeOptions) {
  if (task.type === "video_generate") {
    return getTaskQuote(
      { type: task.type, request: extractVideoTaskPayload(task.requestPayload).payload },
      runtime,
    );
  }
  if (task.type === "video_edit") {
    return getTaskQuote(
      {
        type: task.type,
        request: extractVideoEditTaskPayload(task.requestPayload).payload,
      },
      runtime,
    );
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return getTaskQuote({ type: "image_generate", request: tagged.payload }, runtime);
  }
  if (tagged.operation === "upscale") {
    const request: UpscaleImageTaskRequest =
      task.providerModel === NANO_BANANA_3_MODEL_ID
        ? { ...tagged.payload, engine: NANO_BANANA_3_MODEL_ID }
        : tagged.payload;
    return getTaskQuote({ type: "image_upscale", request }, runtime);
  }
  if (tagged.operation === "inpaint" && task.providerModel === NANO_BANANA_3_MODEL_ID) {
    return getTaskQuote({ type: "image_inpaint", request: tagged.payload }, runtime);
  }
  if (tagged.operation === "expand") {
    return getTaskQuote({ type: "image_expand", request: tagged.payload }, runtime);
  }
  if (isSelfHostMode()) return null;
  if (tagged.operation === "decompose") {
    if (task.providerModel === "bria-ad-delayer") {
      return quoteFixedOperationMicroUsd("image-bria-delayer", runtime);
    }
    if (task.providerModel === NANO_BANANA_3_MODEL_ID) {
      return quoteNanoBanana3DecomposeMicroUsd({ mode: tagged.payload.mode }, runtime);
    }
    return quoteLayerizeMicroUsd({ mode: tagged.payload.mode }, runtime);
  }
  if (tagged.operation === "inpaint") {
    return quoteFixedOperationMicroUsd("image-edit", runtime);
  }
  if (tagged.operation === "vectorize") {
    return quoteFixedOperationMicroUsd("image-vectorize", runtime);
  }
  return quoteFixedOperationMicroUsd("background-remove", runtime);
}
