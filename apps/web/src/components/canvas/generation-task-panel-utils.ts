import {
  ERROR_CODES,
  extractImageTaskPayload,
  type GenerationTaskSummary,
  isApimartContentPolicyMessage,
} from "@repo/shared";
import { getGenerationPreparationErrorMessage } from "@/lib/generation-preparation-error";
import { getModelDisplayName } from "@/lib/model-display";

export function getGenerationTaskActionKind(status: GenerationTaskSummary["status"]) {
  if (status === "queued") {
    return "cancel";
  }

  return null;
}

export function getGenerationTaskStatusLabel(status: GenerationTaskSummary["status"]) {
  switch (status) {
    case "awaiting_submission":
      return "Not generated";
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "succeeded":
      return "Done";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

export function isGenerationTaskSubmissionUnknown(
  task: Pick<GenerationTaskSummary, "status" | "executionPhase">,
) {
  return task.status === "running" && task.executionPhase === "submission_unknown";
}

export function getGenerationTaskStatusKey(
  task: Pick<GenerationTaskSummary, "status" | "executionPhase">,
) {
  if ((task.status === "queued" || task.status === "running") && task.executionPhase) {
    return `rail.taskPhases.${task.executionPhase}` as const;
  }
  return `rail.taskStatuses.${task.status}` as const;
}

/**
 * Read the user's natural-language prompt off a task, if one exists.
 * Returns the trimmed prompt for image_generate and video_generate tasks,
 * and null for upscale / bg_remove (they have no user prompt). Use this for
 * "is there a real prompt to copy / paste" checks.
 */
export function getGenerationTaskRawPrompt(
  task: Pick<GenerationTaskSummary, "type" | "requestPayload">,
): string | null {
  if (task.type === "video_generate") {
    const prompt = (task.requestPayload as { prompt?: unknown }).prompt;
    return typeof prompt === "string" && prompt.trim() ? prompt.trim() : null;
  }

  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "generate") {
      const prompt = tagged.payload.prompt?.trim();
      return prompt ? prompt : null;
    }
  } catch {
    // Unknown payload shape — caller falls back to title.
  }

  return null;
}

/**
 * Derive a user-facing title for a generation task. Tries the natural prompt
 * first (image/video generate), falls back to an operation-specific label for
 * upscale / bg_remove / expand, and finally to a generic "untitled" label. Never
 * returns empty string so the UI always has something to render.
 */
export function getGenerationTaskTitle(
  task: Pick<GenerationTaskSummary, "type" | "requestPayload">,
  copy: {
    upscale: (factor: string) => string;
    bgRemove: string;
    expand: string;
    untitled: string;
  },
): string {
  const prompt = getGenerationTaskRawPrompt(task);
  if (prompt) return prompt;

  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "upscale") return copy.upscale(tagged.payload.upscaleFactor);
    if (tagged.operation === "bg_remove") return copy.bgRemove;
    if (tagged.operation === "expand") return tagged.payload.prompt || copy.expand;
  } catch {
    // Unknown payload shape — fall through.
  }

  return copy.untitled;
}

/**
 * Resolve a friendly model display name. Unknown runtime IDs are still shown
 * without supplier prefixes so the UI never exposes routing details.
 */
export function getGenerationTaskModelDisplay(
  task: Pick<GenerationTaskSummary, "providerModel">,
): string {
  return getModelDisplayName(task.providerModel);
}

export function getGenerationTaskErrorMessage(
  task: Pick<GenerationTaskSummary, "errorCode" | "errorMessage">,
  copy: {
    contentPolicy: string;
    outputPolicy: string;
    deliveryTimeout?: string;
  },
) {
  if (task.errorCode === "generation_delivery_timeout" && copy.deliveryTimeout) {
    return copy.deliveryTimeout;
  }
  if (task.errorCode === ERROR_CODES.GENERATION_OUTPUT_BLOCKED) {
    return copy.outputPolicy;
  }
  if (
    task.errorCode === ERROR_CODES.PROVIDER_CONTENT_POLICY ||
    (task.errorCode === "provider_failed" && isApimartContentPolicyMessage(task.errorMessage))
  ) {
    return copy.contentPolicy;
  }

  return getGenerationPreparationErrorMessage(task.errorCode) ?? task.errorMessage;
}

export function getRecentTaskSummary(
  task: Pick<GenerationTaskSummary, "status" | "type" | "errorCode" | "errorMessage">,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
    contentPolicy: string;
    outputPolicy: string;
    deliveryTimeout?: string;
  },
) {
  const errorMessage = getGenerationTaskErrorMessage(task, copy);
  if (task.status === "failed" && errorMessage) {
    return errorMessage;
  }

  if (task.status === "cancelled") {
    return copy.cancelled;
  }

  if (task.status === "succeeded") {
    return task.type === "video_generate" ? copy.videoReady : copy.imageReady;
  }

  return null;
}
