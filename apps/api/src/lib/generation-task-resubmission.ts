import { isDeepStrictEqual } from "node:util";
import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  type GenerateVideoTaskRequest,
  getActivePricingTariffs,
  isCatalogVideoModelId,
  NANO_BANANA_3_MODEL_ID,
  type QuoteRuntimeOptions,
  quoteFixedOperationMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { getValidatedCatalogVideoModel, pinCatalogVideoRequest } from "./catalog-video-model";
import {
  compileGenerationExecutionSpec,
  withoutEmbeddedExecutionSpec,
} from "./generation-execution-spec";
import { assertProviderRequest } from "./generation-provider-validation";
import { getRetryCapability } from "./generation-task-media-inputs";
import { getTaskQuote, type UpscaleImageTaskRequest } from "./generation-task-pricing";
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
import { rateTableVersion, refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { isSelfHostMode } from "./self-host-mode";

type StoredGenerationTask = Pick<
  typeof generationTasks.$inferSelect,
  "providerModel" | "requestPayload" | "type"
>;

function changedStoredExecution(): never {
  throw new GenerationTaskSubmissionError(
    "This retry no longer matches its stored execution. Start a new generation to review the current price.",
    409,
    "GENERATION_RETRY_INPUT_CHANGED",
  );
}

export async function prepareStoredGenerationTaskSubmission(input: {
  task: StoredGenerationTask;
  aiService: ProviderAvailabilityService;
  providerOverride?: AIProvider;
}) {
  const { task } = input;
  await refreshPricingTariffsIfStale();
  const tariffs = getActivePricingTariffs();
  const nowMs = Date.now();
  const pricingVersion = rateTableVersion(nowMs);

  let storedVideoRequest: GenerateVideoTaskRequest | undefined;
  let pinnedCatalogRequest: GenerateVideoTaskRequest | undefined;

  if (task.type === "video_generate") {
    const extractedVideoRequest = extractVideoTaskPayload(task.requestPayload).payload;
    storedVideoRequest = isCatalogVideoModelId(extractedVideoRequest.model)
      ? withoutEmbeddedExecutionSpec(extractedVideoRequest)
      : extractedVideoRequest;
    assertVideoGenerationParameters(storedVideoRequest, tariffs);
    if (
      (isCatalogVideoModelId(task.providerModel) ||
        isCatalogVideoModelId(storedVideoRequest.model)) &&
      task.providerModel !== storedVideoRequest.model
    ) {
      changedStoredExecution();
    }
    if (isCatalogVideoModelId(storedVideoRequest.model)) {
      const catalogEntry = getValidatedCatalogVideoModel(storedVideoRequest.model, tariffs);
      if (!catalogEntry) changedStoredExecution();
      const pinned = pinCatalogVideoRequest(catalogEntry, storedVideoRequest);
      const oldSpec = (() => {
        try {
          return readGenerationExecutionSpec(task.requestPayload);
        } catch {
          changedStoredExecution();
        }
      })();
      if (!oldSpec) changedStoredExecution();
      let expectedSpec: ReturnType<typeof compileGenerationExecutionSpec>;
      try {
        expectedSpec = compileGenerationExecutionSpec(
          { type: "video_generate", request: pinned },
          "apimart",
          { tariffs },
        );
      } catch {
        changedStoredExecution();
      }
      if (!expectedSpec || !isDeepStrictEqual(oldSpec, expectedSpec)) changedStoredExecution();
      pinnedCatalogRequest = pinned;
    }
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
  if (pinnedCatalogRequest && provider !== "apimart") changedStoredExecution();

  assertCanExecuteGenerationTaskProvider(input.aiService, {
    provider,
    taskType,
    registeredProvider: routed.registeredProvider,
    providerModel: task.providerModel,
  });

  if (imageRequest) {
    assertProviderRequest({ type: "image_generate", request: imageRequest }, provider);
  } else if (task.type === "video_generate") {
    if (!storedVideoRequest) throw new Error("video request was not validated");
    assertProviderRequest(
      {
        type: task.type,
        request: pinnedCatalogRequest ?? storedVideoRequest,
      },
      provider,
      { tariffs },
    );
  } else if (task.type === "video_edit") {
    assertProviderRequest(
      { type: task.type, request: extractVideoEditTaskPayload(task.requestPayload).payload },
      provider,
    );
  }

  const quote = pinnedCatalogRequest
    ? await getTaskQuote(
        { type: "video_generate", request: pinnedCatalogRequest },
        { tariffs, nowMs },
      )
    : await quoteStoredGenerationTask(task, { tariffs, nowMs });
  return {
    provider,
    microUsdToReserve: quote?.microUsd ?? 0,
    pricingVersion,
    quote,
  };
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
  if (tagged.operation === "angle")
    return getTaskQuote({ type: "image_angle", request: tagged.payload }, runtime);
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
