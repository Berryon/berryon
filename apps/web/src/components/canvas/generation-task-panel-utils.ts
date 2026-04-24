import { type GenerationTaskSummary, extractImageTaskPayload } from "@repo/shared";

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

export function getRecentTaskSummary(
  task: Pick<GenerationTaskSummary, "status" | "type" | "errorMessage">,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
  },
) {
  if (task.status === "failed" && task.errorMessage) {
    return task.errorMessage;
  }

  if (task.status === "cancelled") {
    return copy.cancelled;
  }

  if (task.status === "succeeded") {
    return task.type === "video_generate" ? copy.videoReady : copy.imageReady;
  }

  return null;
}
