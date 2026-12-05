import type { AspectRatio, ImageSize, VideoAspectRatio, VideoResolution } from "@repo/shared";
import {
  IMAGE_MODELS,
  type ImageModel,
  VIDEO_MODELS,
  type VideoModelOption,
} from "@/stores/ai-store-constants";
import {
  clampImageParamsForModel,
  clampVideoParamsForModel,
  createDefaultGenerationParams,
  type GenerationParams,
} from "./generation-params";

type MarketingLaunchParams = Record<string, unknown>;

export interface MarketingLaunchIntent {
  source: "marketing";
  toolSlug?: string;
  promptId?: string;
  prompt?: string;
  modelId?: string;
  mode?: string;
  requiresUpload?: boolean;
  params?: MarketingLaunchParams;
}

const BLOCKED_PAYLOAD_KEYS = new Set([
  "base64",
  "blob",
  "data",
  "dataUrl",
  "file",
  "files",
  "localPreviewUrl",
  "previewUrl",
]);

export function parseMarketingLaunchIntent(encoded: string | null): MarketingLaunchIntent | null {
  if (!encoded) {
    return null;
  }

  try {
    const value = JSON.parse(decodeURIComponent(encoded)) as unknown;
    if (!isPlainObject(value) || value.source !== "marketing" || hasUnsafePayload(value)) {
      return null;
    }

    return sanitizeIntent(value);
  } catch {
    return null;
  }
}

export function createGenerationParamsFromMarketingIntent(
  intent: MarketingLaunchIntent | null,
): GenerationParams {
  const defaults = createDefaultGenerationParams();
  if (!intent?.modelId) {
    return defaults;
  }

  const imageModel = IMAGE_MODELS.find((model) => model.id === intent.modelId);
  if (imageModel) {
    return createImageParams(defaults, imageModel, intent.params);
  }

  const videoModel = VIDEO_MODELS.find((model) => model.id === intent.modelId);
  if (videoModel) {
    return createVideoParams(defaults, videoModel, intent.params);
  }

  return defaults;
}

function createImageParams(
  defaults: GenerationParams,
  model: ImageModel,
  params: MarketingLaunchParams | undefined,
): GenerationParams {
  const clamped = clampImageParamsForModel(model, {
    aspectRatio: getStringParam(params, "aspectRatio") as AspectRatio | undefined,
    numberOfImages: getNumberParam(params, "outputs"),
    imageSize: getStringParam(params, "imageSize") as ImageSize | undefined,
  });
  return { ...defaults, currentModel: model, mediaMode: "image", ...clamped };
}

function createVideoParams(
  defaults: GenerationParams,
  model: VideoModelOption,
  params: MarketingLaunchParams | undefined,
): GenerationParams {
  const clamped = clampVideoParamsForModel(model, {
    videoAspectRatio: getStringParam(params, "aspectRatio") as VideoAspectRatio | undefined,
    videoDuration: getNumberParam(params, "duration"),
    videoResolution: getStringParam(params, "resolution") as VideoResolution | undefined,
  });
  return { ...defaults, currentVideoModel: model, mediaMode: "video", ...clamped };
}

function sanitizeIntent(value: Record<string, unknown>): MarketingLaunchIntent {
  const intent: MarketingLaunchIntent = { source: "marketing" };
  copyString(value, intent, "toolSlug");
  copyString(value, intent, "promptId");
  copyString(value, intent, "prompt");
  copyString(value, intent, "modelId");
  copyString(value, intent, "mode");

  if (typeof value.requiresUpload === "boolean") {
    intent.requiresUpload = value.requiresUpload;
  }

  if (isPlainObject(value.params) && !hasUnsafePayload(value.params)) {
    intent.params = value.params;
  }

  return intent;
}

function copyString(
  source: Record<string, unknown>,
  target: MarketingLaunchIntent,
  key: "toolSlug" | "promptId" | "prompt" | "modelId" | "mode",
) {
  const value = source[key];
  if (typeof value === "string" && !isUnsafeString(value)) {
    target[key] = value;
  }
}

function hasUnsafePayload(value: unknown): boolean {
  if (typeof value === "string") {
    return isUnsafeString(value);
  }

  if (Array.isArray(value)) {
    return value.some((entry) => hasUnsafePayload(entry));
  }

  if (!isPlainObject(value)) {
    return false;
  }

  return Object.entries(value).some(([key, entry]) => {
    return BLOCKED_PAYLOAD_KEYS.has(key) || hasUnsafePayload(entry);
  });
}

function getStringParam(params: MarketingLaunchParams | undefined, key: string) {
  const value = params?.[key];
  return typeof value === "string" ? value : undefined;
}

function getNumberParam(params: MarketingLaunchParams | undefined, key: string) {
  const value = params?.[key];
  return typeof value === "number" ? value : undefined;
}

function isUnsafeString(value: string) {
  return value.startsWith("data:") || value.startsWith("blob:");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}
