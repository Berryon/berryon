import { extractImageTaskPayload, type GenerationTaskSummary } from "@repo/shared";
import { i18n } from "@/i18n";
import { resolveGenerationErrorMessage } from "@/lib/generation-preparation-error";
import { getModelDisplayName } from "@/lib/model-display";
import { canvasErrors as enCanvasErrors } from "@/locales/en/canvas-errors";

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
  task: Pick<GenerationTaskSummary, "status" | "executionPhase" | "inputUploadPercent">,
) {
  const active = task.status === "queued" || task.status === "running";
  if (active && task.inputUploadPercent != null) return "rail.taskPhases.uploading_inputs" as const;
  if (active && task.executionPhase) {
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
    angle: string;
    bgRemove: string;
    vectorize?: string;
    expand: string;
    untitled: string;
  },
): string {
  const prompt = getGenerationTaskRawPrompt(task);
  if (prompt) return prompt;

  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation === "upscale") return copy.upscale(tagged.payload.upscaleFactor);
    if (tagged.operation === "angle") return copy.angle;
    if (tagged.operation === "bg_remove") return copy.bgRemove;
    if (tagged.operation === "vectorize") return copy.vectorize ?? "Vectorize";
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
    cancelled?: string;
    failed?: string;
  },
) {
  return resolveGenerationErrorMessage(task.errorCode, {
    contentPolicy: copy.contentPolicy,
    outputPolicy: copy.outputPolicy,
    deliveryTimeout: copy.deliveryTimeout,
    cancelled: copy.cancelled,
    fallback: copy.failed,
  });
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
    failed?: string;
  },
) {
  if (task.status === "failed") {
    return (
      getGenerationTaskErrorMessage(task, copy) ??
      copy.failed ??
      i18n.t("canvas:errors.generation.failed", {
        defaultValue: enCanvasErrors.generation.failed,
      })
    );
  }

  if (task.status === "cancelled") {
    return copy.cancelled;
  }

  if (task.status === "succeeded") {
    return task.type === "video_generate" ? copy.videoReady : copy.imageReady;
  }

  return null;
}

export interface GeneratedFileItem {
  id: string;
  url: string;
  mediaType: "image" | "video";
  coverUrl: string | null;
  title: string | null;
  createdAt: string;
  taskId: string | null;
}

export interface ProjectMediaRecord {
  id: string;
  r2Url: string;
  mediaType: string;
  coverR2Url?: string | null;
  prompt?: string | null;
  source?: string | null;
  createdAt: string | Date;
}

/** Tasks that still need attention in the Generated files drawer. */
export function isGenerationTaskPending(status: GenerationTaskSummary["status"]) {
  return status === "queued" || status === "running" || status === "failed";
}

/**
 * Flatten finished task outputs and the project's stored media into one newest-first list.
 * Task outputs win on duplicate media ids since they carry the prompt the user just ran;
 * plain uploads stay out because this list is about generated media.
 */
export function mergeGeneratedFiles(
  tasks: ReadonlyArray<
    Pick<
      GenerationTaskSummary,
      "id" | "status" | "type" | "requestPayload" | "results" | "finishedAt" | "updatedAt"
    >
  >,
  projectMedia: ReadonlyArray<ProjectMediaRecord>,
): GeneratedFileItem[] {
  const items = new Map<string, GeneratedFileItem>();
  for (const task of tasks) {
    if (task.status !== "succeeded") continue;
    const title = getGenerationTaskRawPrompt(task);
    for (const result of task.results ?? []) {
      if (items.has(result.mediaId)) continue;
      items.set(result.mediaId, {
        id: result.mediaId,
        url: result.url,
        mediaType: result.mediaType,
        coverUrl: result.coverUrl ?? null,
        title,
        createdAt: task.finishedAt ?? task.updatedAt,
        taskId: task.id,
      });
    }
  }
  for (const media of projectMedia) {
    if (items.has(media.id) || media.source === "upload") continue;
    items.set(media.id, {
      id: media.id,
      url: media.r2Url,
      mediaType: media.mediaType === "video" ? "video" : "image",
      coverUrl: media.coverR2Url ?? null,
      title: media.prompt?.trim() || null,
      createdAt:
        media.createdAt instanceof Date ? media.createdAt.toISOString() : String(media.createdAt),
      taskId: null,
    });
  }
  return [...items.values()].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
  );
}
