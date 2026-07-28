/**
 * Generation task agent actions (unified image + video)
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { GenerationTaskSubmittedAction } from "@repo/shared";
import type { Editor } from "tldraw";

const PLACEHOLDER_GAP = 24;

export function getGenerationTaskPlaceholderIndexes(
  action: GenerationTaskSubmittedAction,
): number[] {
  const outputCount = action.mediaType === "image" ? (action.outputCount ?? 1) : 1;
  return Array.from({ length: outputCount }, (_, index) => index);
}

function getPlaceholderLayout(
  editor: Editor,
  aspectRatio: string,
  mediaType: "image" | "video",
  outputCount: number,
): { x: number; y: number; width: number; height: number } {
  const { width, height } =
    mediaType === "video"
      ? getVideoPlaceholderDimensions(aspectRatio)
      : getPlaceholderDimensions(aspectRatio);
  const layoutWidth = width * outputCount + PLACEHOLDER_GAP * (outputCount - 1);
  const position = findNonOverlappingPosition(editor, [], layoutWidth, height, {
    gap: PLACEHOLDER_GAP,
  });
  return { ...position, width, height };
}

/**
 * Handle the unified `generation_task_submitted` SSE event.
 * Creates a placeholder shape bound to the real DB taskId and registers
 * the task in the generation task store so polling picks it up.
 */
export function executeGenerationTaskSubmitted(
  action: GenerationTaskSubmittedAction,
  editor: Editor,
): boolean {
  try {
    const mediaType = action.mediaType === "video" ? "video" : "image";
    const outputIndexes = getGenerationTaskPlaceholderIndexes(action);
    const layout = getPlaceholderLayout(
      editor,
      action.aspectRatio || "1:1",
      mediaType,
      outputIndexes.length,
    );
    for (const outputIndex of outputIndexes) {
      createPlaceholderShape(editor, {
        taskId: action.taskId,
        outputIndex,
        aspectRatio: action.aspectRatio || "1:1",
        modelId: "agent",
        modelName: "Agent",
        prompt: action.prompt,
        imageSize: "1K",
        mediaType,
        name: action.name,
        position: {
          x: layout.x + outputIndex * (layout.width + PLACEHOLDER_GAP),
          y: layout.y + layout.height / 2,
          anchorLeft: true,
        },
      });
    }
    requestCanvasSave();

    // Register task in the generation task store so GenerationTaskSync starts polling.
    // projectId comes from the SSE event payload (set by the backend).
    const now = new Date().toISOString();
    const taskStore = useGenerationTaskStore.getState();
    taskStore.upsertTasks([
      {
        id: action.taskId,
        projectId: action.projectId,
        userId: "",
        type: action.mediaType === "video" ? "video_generate" : "image_generate",
        source: "agent",
        status: "queued",
        priority: 0,
        requestPayload: {},
        provider: "",
        providerModel: "",
        providerTaskId: null,
        providerRequestId: null,
        creditsReserved: 0,
        creditsReservationStatus: "pending",
        errorCode: null,
        errorMessage: null,
        attemptCount: 0,
        queuePosition: null,
        etaSeconds: null,
        results: null,
        startedAt: null,
        finishedAt: null,
        heartbeatAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    void taskStore
      .refreshTasks([action.taskId], { includePayload: true })
      .catch((error) => console.warn("[Agent] Failed to hydrate generation task:", error));

    return true;
  } catch (err) {
    console.warn("[Agent] Failed to handle generation_task_submitted:", err);
    return false;
  }
}
