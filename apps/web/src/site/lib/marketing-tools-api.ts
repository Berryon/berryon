import type { GenerationTaskSummary } from "@repo/shared";
import {
  type AIModel,
  type AspectRatio,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  quoteImageMicroUsd,
  resolveImageOutputCount,
} from "@repo/shared";
import type { MarketingPrompt } from "../data";

export type MarketingToolTaskSummary = Omit<GenerationTaskSummary, "requestPayload"> & {
  requestPayload?: GenerationTaskSummary["requestPayload"];
  marketingTool?: { toolSlug: string } | null;
};

export type GenerateMarketingToolResponse = {
  task: MarketingToolTaskSummary;
};

export type StatusMarketingToolResponse = {
  tasks: MarketingToolTaskSummary[];
};

export type ContinueMarketingToolResponse = {
  mediaId: string;
  canvasUrl: string;
};

export type MarketingToolGenerateRequest = {
  toolSlug: string;
  promptSlug?: string;
  prompt?: string;
  model: string;
  aspectRatio: string;
  imageSize: "1K";
  numberOfImages: 1;
  quality: "medium";
  referenceImages?: string[];
};

export type FixedImageOperationSlug = "ai-background-remover" | "ai-image-upscaler";

export type MarketingToolFixedOperationRequest = {
  imageUrl: string;
  promptSlug?: string;
  toolSlug: FixedImageOperationSlug;
  upscaleFactor?: "x2" | "x4";
};

export type LayerizeMarketingToolRequest = {
  imageUrl: string;
  mode: "fast" | "quality";
  toolSlug: "image-layer-separator" | "seedream-5-pro-layerize";
};

export type LayerizeOfferResponse = {
  complimentaryAvailable: boolean;
  userChargeCap: number;
};

export const ACTIVE_TASK_STATUSES = new Set(["queued", "running"]);
export const TERMINAL_TASK_STATUSES = new Set(["succeeded", "failed", "cancelled"]);

const KNOWN_ASPECT_RATIOS = new Set([
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "21:9",
  "1:4",
  "4:1",
  "1:8",
  "8:1",
  "auto",
]);
const DEFAULT_ASPECT_RATIO = "4:5";

export function storageKey(toolSlug: string, suffix: string) {
  return `berryon-marketing-tool:${toolSlug}:${suffix}`;
}

export function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The tool still works without draft persistence.
  }
}

export function removeStorage(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

export function consumePendingMarketingGeneration(
  key: string,
  {
    ready,
    canSubmit,
    expectedToken,
  }: { ready: boolean; canSubmit: boolean; expectedToken: string | null },
) {
  if (!ready) return false;
  const pendingToken = readStorage(key);
  // A new mount cannot resume a previous mount's login attempt or local File.
  removeStorage(key);
  return canSubmit && Boolean(expectedToken) && pendingToken === expectedToken;
}

export function canReplaceMarketingToolReference(submitting: boolean, hasActiveTask: boolean) {
  return !submitting && !hasActiveTask;
}

export function getPromptAspectRatio(prompt: MarketingPrompt | undefined) {
  const raw =
    typeof prompt?.suggestedParams.aspectRatio === "string"
      ? prompt.suggestedParams.aspectRatio
      : prompt?.aspectRatio;
  return normalizeAspectRatio(raw) ?? DEFAULT_ASPECT_RATIO;
}

export function getTaskAspectRatio(task: MarketingToolTaskSummary | null) {
  const requestPayload = task?.requestPayload;
  if (!isRecord(requestPayload)) return null;

  const requestPayloadRecord = requestPayload as Record<string, unknown>;
  const payload = isRecord(requestPayloadRecord.payload)
    ? requestPayloadRecord.payload
    : requestPayloadRecord;
  return normalizeAspectRatio(payload.aspectRatio);
}

export function getTaskModelId(task: MarketingToolTaskSummary | null) {
  const requestPayload = task?.requestPayload;
  if (!isRecord(requestPayload)) return task?.providerModel ?? null;

  const requestPayloadRecord = requestPayload as Record<string, unknown>;
  const payload = isRecord(requestPayloadRecord.payload)
    ? requestPayloadRecord.payload
    : requestPayloadRecord;
  return typeof payload.model === "string" ? payload.model : (task?.providerModel ?? null);
}

export function getTaskMarketingToolMetadata(task: MarketingToolTaskSummary | null) {
  if (task?.marketingTool) return { toolSlug: task.marketingTool.toolSlug, promptSlug: null };
  const requestPayload = task?.requestPayload;
  if (!isRecord(requestPayload)) return null;

  const requestPayloadRecord = requestPayload as Record<string, unknown>;
  if (!isRecord(requestPayloadRecord.metadata)) return null;

  const metadata = requestPayloadRecord.metadata;
  if (!isRecord(metadata.marketingTool)) return null;

  const marketingTool = metadata.marketingTool;
  if (typeof marketingTool.toolSlug !== "string") return null;

  return {
    toolSlug: marketingTool.toolSlug,
    promptSlug: typeof marketingTool.promptSlug === "string" ? marketingTool.promptSlug : null,
  };
}

export function toCssAspectRatio(aspectRatio: string) {
  const normalized = normalizeAspectRatio(aspectRatio);
  if (!normalized || normalized === "auto") return DEFAULT_ASPECT_RATIO.replace(":", " / ");

  return normalized.replace(":", " / ");
}

export function buildMarketingToolGenerateRequest({
  aspectRatio,
  modelId,
  toolSlug,
  prompt,
  referenceImageUrl,
  selectedPrompt,
}: {
  aspectRatio?: string;
  modelId?: string;
  toolSlug: string;
  prompt?: string;
  referenceImageUrl?: string | null;
  selectedPrompt: MarketingPrompt | undefined;
}): MarketingToolGenerateRequest {
  return {
    toolSlug,
    ...(selectedPrompt?.slug ? { promptSlug: selectedPrompt.slug } : {}),
    ...(prompt?.trim() ? { prompt: prompt.trim() } : {}),
    model: modelId ?? selectedPrompt?.recommendedModel ?? "gpt-image-2.6-flare",
    aspectRatio: normalizeAspectRatio(aspectRatio) ?? getPromptAspectRatio(selectedPrompt),
    imageSize: "1K",
    numberOfImages: 1,
    quality: "medium",
    ...(referenceImageUrl ? { referenceImages: [referenceImageUrl] } : {}),
  };
}

export function getFixedOperationEndpoint(toolSlug: FixedImageOperationSlug) {
  if (toolSlug === "ai-image-upscaler") return "/api/marketing-tools/upscale";
  return "/api/marketing-tools/remove-background";
}

export function estimateMarketingToolMicroUsd(
  selectedPrompt: MarketingPrompt | undefined,
  options: { aspectRatio?: string; modelId?: string; referenceImageCount?: number } = {},
) {
  const request = buildMarketingToolGenerateRequest({
    aspectRatio: options.aspectRatio,
    modelId: options.modelId,
    toolSlug: "marketing-tool",
    prompt: selectedPrompt?.prompt ?? "",
    selectedPrompt,
  });
  const aspectRatio = normalizeAspectRatio(request.aspectRatio) as AspectRatio | null;
  if (!aspectRatio) return null;

  try {
    return quoteImageMicroUsd({
      modelId: request.model as AIModel,
      imageSize: request.imageSize,
      numberOfImages: resolveImageOutputCount(
        getImageModelConfig(request.model as AIModel),
        request.numberOfImages,
      ),
      referenceImageCount: options.referenceImageCount ?? 0,
      quality: request.quality,
      aspectRatio,
      ...getMarketingToolDimensions(request.model, aspectRatio),
    }).microUsd;
  } catch {
    return null;
  }
}

export function getTaskStatusLabel(task: MarketingToolTaskSummary | null) {
  if (!task) return "Ready";
  if (task.status === "queued") {
    return task.queuePosition ? `Queued · ${task.queuePosition + 1} ahead` : "Queued";
  }
  if (task.status === "running") return "Generating";
  if (task.status === "succeeded") return "Result ready";
  if (task.status === "cancelled") return "Cancelled";
  return "Failed";
}

export function getPrimaryImageResult(task: MarketingToolTaskSummary | null) {
  return task?.results?.find((result) => result.mediaType === "image") ?? null;
}

function normalizeAspectRatio(raw: unknown) {
  if (typeof raw !== "string") return null;

  const normalized = raw.replace(/\s*\/\s*/g, ":").trim();
  return KNOWN_ASPECT_RATIOS.has(normalized) ? normalized : null;
}

function getMarketingToolDimensions(model: string, aspectRatio: AspectRatio) {
  if (!getImageModelConfig(model as AIModel).supportsCustomDimensions || aspectRatio === "auto") {
    return {};
  }

  return getDefaultGptImage2Dimensions(aspectRatio) ?? {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
