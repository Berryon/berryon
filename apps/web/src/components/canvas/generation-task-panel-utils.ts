import {
  type AIModel,
  ERROR_CODES,
  type GenerationTaskSummary,
  IMAGE_MODEL_REGISTRY,
  VIDEO_MODEL_REGISTRY,
  type VideoModel,
  extractImageTaskPayload,
  findToolModel,
} from "@repo/shared";

export function getGenerationTaskActionKind(status: GenerationTaskSummary["status"]) {
  if (status === "queued") {
    return "cancel";
  }

  return null;
}

export function getGenerationTaskStatusLabel(status: GenerationTaskSummary["status"]) {
  switch (status) {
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
 * upscale / bg_remove, and finally to a generic "untitled" label. Never
 * returns empty string so the UI always has something to render.
 */
export function getGenerationTaskTitle(
  task: Pick<GenerationTaskSummary, "type" | "requestPayload">,
  copy: {
    upscale: (factor: string) => string;
    bgRemove: string;
    untitled: string;
  },
): string {
  const prompt = getGenerationTaskRawPrompt(task);
  if (prompt) return prompt;

  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "upscale") return copy.upscale(tagged.payload.upscaleFactor);
    if (tagged.operation === "bg_remove") return copy.bgRemove;
  } catch {
    // Unknown payload shape — fall through.
  }

  return copy.untitled;
}

/**
 * Resolve a friendly provider-model display name by consulting the three
 * registries in order: tool (upscale / bg_remove), image, video. If the ID
 * isn't registered anywhere, fall back to the raw providerModel string so
 * the UI never renders empty.
 */
export function getGenerationTaskModelDisplay(
  task: Pick<GenerationTaskSummary, "providerModel">,
): string {
  const tool = findToolModel(task.providerModel);
  if (tool) return tool.displayName;

  const image = IMAGE_MODEL_REGISTRY[task.providerModel as AIModel];
  if (image) return image.name;

  const video = VIDEO_MODEL_REGISTRY[task.providerModel as VideoModel];
  if (video) return video.name;

  return task.providerModel;
}

export function getGenerationTaskErrorMessage(
  task: Pick<GenerationTaskSummary, "errorCode" | "errorMessage">,
  copy: {
    contentPolicy: string;
  },
) {
  if (task.errorCode === ERROR_CODES.PROVIDER_CONTENT_POLICY) {
    return copy.contentPolicy;
  }

  return task.errorMessage;
}

export function getRecentTaskSummary(
  task: Pick<GenerationTaskSummary, "status" | "type" | "errorCode" | "errorMessage">,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
    contentPolicy: string;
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
