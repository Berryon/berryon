import {
  GENERATION_EXECUTION_ENGINES,
  type GenerationExecutionEngine,
} from "@repo/generation-core";
import type { AIProvider } from "@repo/shared";
import { isAuthAdminUserId } from "../auth-admin-ids";
import { env } from "../env";
import { getWorkflowCapabilityProvider } from "./generation-workflow-capabilities";

export type { GenerationExecutionEngine };
export { GENERATION_EXECUTION_ENGINES, getWorkflowCapabilityProvider };
export type GenerationExecutionMode = GenerationExecutionEngine | "canary";

export function resolveGenerationExecutionEngine(input: {
  mode: GenerationExecutionMode;
  userId: string;
  isAdminUser?: (userId: string) => boolean;
}): GenerationExecutionEngine {
  if (input.mode !== "canary") {
    return input.mode;
  }

  return input.isAdminUser?.(input.userId) ? "cloudflare_workflow" : "legacy_worker";
}

export function getGenerationExecutionEngine(userId: string): GenerationExecutionEngine {
  return resolveGenerationExecutionEngine({
    mode: env.GENERATION_EXECUTION_ENGINE,
    userId,
    isAdminUser: isAuthAdminUserId,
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

function isApimartLayerizeSource(value: string): boolean {
  if (!isHttpUrl(value)) return false;
  return /\.(?:png|jpe?g)$/i.test(new URL(value).pathname);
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
    if (mediaInputs?.length !== 1) return null;
    if (input.providerModel === "seedream-5-pro") {
      return mediaInputs.every(isApimartLayerizeSource) ? provider : null;
    }
    return allHttpUrls(mediaInputs) ? provider : null;
  }

  if (input.taskType === "image_inpaint") {
    return mediaInputs?.length === 2 && allHttpUrls(mediaInputs) ? provider : null;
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
