import {
  GENERATION_EXECUTION_ENGINES,
  type GenerationExecutionEngine,
} from "@repo/generation-core";
import type { AIProvider, VideoModel } from "@repo/shared";
import { env } from "../env";

export { GENERATION_EXECUTION_ENGINES };
export type { GenerationExecutionEngine };
export type GenerationExecutionMode = GenerationExecutionEngine | "canary";

export function parseGenerationCanaryUserIds(raw: string | undefined): ReadonlySet<string> {
  if (!raw) return new Set();

  return new Set(
    raw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function resolveGenerationExecutionEngine(input: {
  mode: GenerationExecutionMode;
  userId: string;
  canaryUserIds?: ReadonlySet<string>;
}): GenerationExecutionEngine {
  if (input.mode !== "canary") {
    return input.mode;
  }

  return input.canaryUserIds?.has(input.userId) ? "cloudflare_workflow" : "legacy_worker";
}

export function getGenerationExecutionEngine(userId: string): GenerationExecutionEngine {
  return resolveGenerationExecutionEngine({
    mode: env.GENERATION_EXECUTION_ENGINE,
    userId,
    canaryUserIds: parseGenerationCanaryUserIds(env.GENERATION_WORKFLOW_CANARY_USER_IDS),
  });
}

export function constrainGenerationExecutionEngineToMigratedCapabilities(input: {
  engine: GenerationExecutionEngine;
  taskType: string;
  providerModel: string;
  referenceImages?: readonly string[];
  mediaInputs?: readonly string[];
}): GenerationExecutionEngine {
  if (input.engine !== "cloudflare_workflow") return input.engine;
  return getMigratedWorkflowProvider(input) ? "cloudflare_workflow" : "legacy_worker";
}

const APIMART_IMAGE_MODELS = new Set([
  "nano-banana-2",
  "nano-banana-pro",
  "seedream-5-lite",
  "seedream-5-pro",
  "flux-2-pro",
  "gpt-image-1.5",
  "gpt-image-2",
]);

const APIMART_MIDJOURNEY_MODELS = new Set(["midjourney-v8.2", "midjourney-v8.1", "midjourney-v7"]);
// Keep this as an explicit reviewed capability list. The shared model registry
// describes provider ownership, but does not by itself prove that the
// Cloudflare provider adapter supports every future APIMart model.
const APIMART_VIDEO_MODELS: ReadonlySet<VideoModel> = new Set([
  "veo-3.1-generate-preview",
  "veo-3.1-fast-generate-preview",
  "kling-v3-pro",
  "seedance-v1.5-pro",
  "seedance-2.0",
  "seedance-2.0-fast",
  "happy-horse",
]);
const APIMART_VIDEO_EDIT_MODELS: ReadonlySet<VideoModel> = new Set(["happy-horse"]);

function isHttpUrl(value: string): boolean {
  if (typeof value !== "string" || value !== value.trim()) return false;

  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function allHttpUrls(values: readonly string[] | undefined): boolean {
  return values?.every(isHttpUrl) ?? true;
}

export function getMigratedWorkflowProvider(input: {
  taskType: string;
  providerModel: string;
  referenceImages?: readonly string[];
  mediaInputs?: readonly string[];
}): AIProvider | null {
  const mediaInputs = input.mediaInputs ?? input.referenceImages;
  const provider = getWorkflowCapabilityProvider({
    taskType: input.taskType,
    providerModel: input.providerModel,
    mediaInputCount: mediaInputs?.length ?? 0,
  });
  if (!provider) return null;
  if (input.taskType === "image_decompose") {
    return mediaInputs?.length === 1 && allHttpUrls(mediaInputs) ? provider : null;
  }

  if (input.taskType === "image_upscale" || input.taskType === "image_background_remove") {
    // Unlike text-only generation, these operations always have one source
    // image. Do not treat omitted media as an empty, valid input.
    return mediaInputs?.length === 1 && allHttpUrls(mediaInputs) ? provider : null;
  }
  if (input.taskType === "image_expand") {
    return mediaInputs?.length === 1 && allHttpUrls(mediaInputs) ? provider : null;
  }

  if (input.taskType === "video_generate" || input.taskType === "video_edit") {
    // Text-only video generation has no media to validate. Any supplied
    // reference/frame/edit media must already be an ordinary HTTP(S) URL so
    // the Workflow runtime never has to interpret browser-local data.
    return allHttpUrls(mediaInputs) ? provider : null;
  }

  return allHttpUrls(mediaInputs) ? provider : null;
}

export function getWorkflowCapabilityProvider(input: {
  taskType: string;
  providerModel: string;
  mediaInputCount?: number;
}): AIProvider | null {
  if (input.taskType === "image_decompose") return "fal";
  if (input.taskType === "image_upscale" || input.taskType === "image_background_remove") {
    return "fal";
  }
  if (input.taskType === "image_expand") {
    return input.providerModel === "fal-ai/flux-2-pro/outpaint" ? "fal" : null;
  }
  if (input.taskType === "video_generate" || input.taskType === "video_edit") {
    if (
      !APIMART_VIDEO_MODELS.has(input.providerModel as VideoModel) ||
      (input.taskType === "video_edit" &&
        !APIMART_VIDEO_EDIT_MODELS.has(input.providerModel as VideoModel))
    ) {
      return null;
    }
    return "apimart";
  }
  if (input.taskType !== "image_generate") return null;

  if (input.providerModel === "nano-banana-2" && (input.mediaInputCount ?? 0) === 0) {
    return "fal";
  }
  if (input.providerModel === "seedream-4.5") return "fal";
  if (APIMART_MIDJOURNEY_MODELS.has(input.providerModel)) {
    return "apimart";
  }
  return APIMART_IMAGE_MODELS.has(input.providerModel) ? "apimart" : null;
}
