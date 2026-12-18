import { type GenerationExecutionEngine, validateIdempotencyKey } from "@repo/generation-core";
import type { generationTasks } from "../db/schema";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";

export function getValidatedGenerationIdempotencyKey(
  value: string | undefined,
  executionEngine: GenerationExecutionEngine,
): string | null {
  const validation = value === undefined ? null : validateIdempotencyKey(value);
  if (validation && !validation.ok) {
    throw new GenerationTaskSubmissionError(
      `Invalid idempotency key: ${validation.code}`,
      400,
      "INVALID_IDEMPOTENCY_KEY",
    );
  }

  const key = validation?.ok ? validation.value : null;
  if (executionEngine === "cloudflare_workflow" && !key) {
    throw new GenerationTaskSubmissionError(
      "Idempotency key is required for Cloudflare Workflow submissions",
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
    );
  }
  return key;
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

export function assertIdempotentReplayMatches(
  existing: typeof generationTasks.$inferSelect,
  input: {
    projectId: string | null;
    source: string;
    type: (typeof generationTasks.$inferSelect)["type"];
    providerModel: string;
    privateAvatarRequestHash?: string;
  },
) {
  if (
    existing.projectId === input.projectId &&
    existing.source === input.source &&
    existing.type === input.type &&
    existing.providerModel === input.providerModel &&
    ("privateAvatarRequestHash" in existing.requestPayload
      ? existing.requestPayload.privateAvatarRequestHash
      : undefined) === input.privateAvatarRequestHash
  ) {
    return;
  }

  throw new GenerationTaskSubmissionError(
    "Idempotency key was already used for a different generation command",
    409,
    "IDEMPOTENCY_KEY_REUSED",
  );
}
