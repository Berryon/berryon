import {
  type AgentMediaResultEvent,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  type GenerationTaskAgentOrigin,
  type GenerationTaskSummary,
} from "@repo/shared";
import { z } from "zod";
import { readGenerationBinding } from "@/lib/generation-binding";
import { getGenerationTaskErrorMessage } from "./generation-task-panel-utils";

type ResolutionStatus = Extract<
  GenerationTaskSummary["status"],
  "succeeded" | "failed" | "cancelled"
>;

export interface PendingGenerationBinding {
  shapeId: string;
  taskId: string;
  outputIndex: number;
  mediaType: "image" | "video";
}

export interface GenerationTaskResolutionToast {
  taskId: string;
  status: ResolutionStatus;
  message: string;
}

const GENERATION_TASK_POLL_INTERVAL_MS = 2_000;
const GENERATION_TASK_MAX_RETRY_DELAY_MS = 30_000;
const generationTaskIdSchema = z.guid();

export function getGenerationTaskPollDelayMs(
  consecutiveFailures: number,
  hasActiveTasks = true,
): number {
  const failureCount = Math.max(0, Math.floor(consecutiveFailures));
  return Math.min(
    GENERATION_TASK_MAX_RETRY_DELAY_MS,
    (hasActiveTasks ? GENERATION_TASK_POLL_INTERVAL_MS : 30_000) * 2 ** failureCount,
  );
}

const isVideoTask = (task: GenerationTaskSummary): boolean =>
  task.type === "video_generate" || task.type === "video_edit";

export function getGenerationTaskAgentOrigin(
  task: GenerationTaskSummary,
): GenerationTaskAgentOrigin | null {
  // A user retry is a new attempt, not a confirmation of the original tool call.
  if (task.source !== "agent" || task.retryOfTaskId) return null;

  try {
    const tagged = isVideoTask(task)
      ? extractVideoTaskPayload(task.requestPayload)
      : extractImageTaskPayload(task.requestPayload);
    return tagged.metadata?.agent ?? null;
  } catch {
    return null;
  }
}

function getTaskOperation(task: GenerationTaskSummary): string | null {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const operation = (payload as { operation?: unknown }).operation;
  return typeof operation === "string" ? operation : null;
}

function getPayloadString(task: GenerationTaskSummary, key: "name" | "prompt"): string | undefined {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }

  const directValue = (payload as Record<string, unknown>)[key];
  if (typeof directValue === "string" && directValue.trim().length > 0) {
    return directValue;
  }

  const nestedPayload = (payload as { payload?: unknown }).payload;
  if (!nestedPayload || typeof nestedPayload !== "object" || Array.isArray(nestedPayload)) {
    return undefined;
  }

  const nestedValue = (nestedPayload as Record<string, unknown>)[key];
  return typeof nestedValue === "string" && nestedValue.trim().length > 0 ? nestedValue : undefined;
}

export function collectPendingGenerationBindings(
  shapes: Array<{
    id: string;
    type: string;
    meta: unknown;
  }>,
): PendingGenerationBinding[] {
  return shapes.flatMap((shape) => {
    if (shape.type !== "image" && shape.type !== "video") {
      return [];
    }

    // Only the deliverable ledger can accept the final asset for a slot.
    if (shape.meta && typeof shape.meta === "object" && "deliverableId" in shape.meta) return [];
    const binding = readGenerationBinding(shape.meta);
    if (
      binding?.status !== "pending" ||
      !generationTaskIdSchema.safeParse(binding.taskId).success
    ) {
      return [];
    }

    return [
      {
        shapeId: shape.id,
        taskId: binding.taskId,
        outputIndex: binding.outputIndex,
        mediaType: binding.mediaType,
      },
    ];
  });
}

export function findResolvedGenerationShapeId(
  shapes: Array<{ id: string; meta: unknown }>,
  binding: Pick<PendingGenerationBinding, "taskId" | "outputIndex">,
): string | undefined {
  return shapes.find((shape) => {
    const resolved = readGenerationBinding(shape.meta);
    return (
      resolved?.taskId === binding.taskId &&
      resolved.outputIndex === binding.outputIndex &&
      (resolved.status === "applied" || resolved.status === "succeeded")
    );
  })?.id;
}

export function getResultForBinding(
  task: GenerationTaskSummary,
  binding: PendingGenerationBinding,
): { kind: "image" | "video"; mediaId: string; resultUrl: string } | null {
  if (task.status !== "succeeded" || !task.results) {
    return null;
  }

  const result = task.results[binding.outputIndex];
  if (!result) {
    return null;
  }

  return {
    kind: result.mediaType,
    mediaId: result.mediaId,
    resultUrl: result.url,
  };
}

export function getAgentMediaResultEventsForTask(
  task: GenerationTaskSummary,
  runId: string,
): AgentMediaResultEvent[] {
  if (task.source !== "agent" || task.status !== "succeeded" || !task.results) {
    return [];
  }

  const prompt = getPayloadString(task, "prompt");
  const name = getPayloadString(task, "name");
  const createdAt = task.finishedAt ?? task.updatedAt;

  return task.results.map((result) => {
    const payload: AgentMediaResultEvent["payload"] = {
      mediaType: result.mediaType,
      url: result.url,
      taskId: task.id,
      mediaId: result.mediaId,
    };

    if (prompt) payload.prompt = prompt;
    if (task.providerModel) payload.model = task.providerModel;
    if (name) payload.name = name;

    return {
      id: `${task.id}:media_result:${result.mediaId}`,
      runId,
      createdAt,
      type: "media_result",
      payload,
    };
  });
}

/** A task treated as failed (e.g. delivery timeout, refunded) later delivered real results. */
export function isLateRecoveredTask(
  task: GenerationTaskSummary,
  previousStatus: GenerationTaskSummary["status"] | undefined,
): boolean {
  return (
    previousStatus === "failed" &&
    task.status === "succeeded" &&
    (task.results?.length ?? 0) > 0 &&
    getTaskOperation(task) !== "decompose"
  );
}

export function getGenerationTaskResolutionToasts(
  tasks: GenerationTaskSummary[],
  previousStatuses: Map<string, GenerationTaskSummary["status"]>,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
    imageFailed: string;
    videoFailed: string;
    contentPolicy: string;
    outputPolicy: string;
    deliveryTimeout?: string;
    recoveredResult?: string;
  },
): GenerationTaskResolutionToast[] {
  const toasts: GenerationTaskResolutionToast[] = [];

  for (const task of tasks) {
    const previousStatus = previousStatuses.get(task.id);
    if (!previousStatus || previousStatus === task.status) {
      continue;
    }

    // Decompose tasks dispatch their own (more specific) toasts via the
    // generation-task store finalize handlers. Skip the generic copy here
    // so we don't double-toast.
    const operation = getTaskOperation(task);
    if (operation === "decompose") {
      continue;
    }

    // A timed-out placeholder was removed; the client places the late result back on the canvas.
    if (
      previousStatus === "failed" &&
      task.status === "succeeded" &&
      task.reservationStatus === "refunded" &&
      copy.recoveredResult
    ) {
      toasts.push({ taskId: task.id, status: "succeeded", message: copy.recoveredResult });
      continue;
    }

    // Other success is announced only after the bound canvas result is saved.
    if (task.status === "failed") {
      const errorMessage = getGenerationTaskErrorMessage(task, copy);
      toasts.push({
        taskId: task.id,
        status: "failed",
        message: errorMessage || (isVideoTask(task) ? copy.videoFailed : copy.imageFailed),
      });
      continue;
    }

    if (task.status === "cancelled") {
      toasts.push({
        taskId: task.id,
        status: "cancelled",
        message: copy.cancelled,
      });
    }
  }

  return toasts;
}
