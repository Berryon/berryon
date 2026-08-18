import {
  GENERATION_EXECUTION_ENGINES,
  type GenerationExecutionEngine,
} from "@repo/generation-core";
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
}): GenerationExecutionEngine {
  if (input.engine !== "cloudflare_workflow") return input.engine;
  const isFirstMigratedSlice =
    input.taskType === "image_generate" &&
    input.providerModel === "nano-banana-2" &&
    (!input.referenceImages || input.referenceImages.length === 0);
  return isFirstMigratedSlice ? "cloudflare_workflow" : "legacy_worker";
}
