/**
 * Generation task agent actions (unified image + video)
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { GenerationTaskSubmittedAction } from "@repo/shared";
import type { Editor } from "tldraw";

const PLACEHOLDER_GAP = 24;

// Track placeholders created in the current agent turn for grid layout
let pendingPlaceholderCount = 0;
let lastPlaceholderTimestamp = 0;

export function getGenerationTaskPlaceholderIndexes(
  action: GenerationTaskSubmittedAction,
): number[] {
  const outputCount = action.mediaType === "image" ? (action.outputCount ?? 1) : 1;
  return Array.from({ length: outputCount }, (_, index) => index);
}

function getNextPlaceholderOffset(
  editor: Editor,
  aspectRatio: string,
  mediaType: "image" | "video",
): { x: number; y: number } | undefined {
  const now = Date.now();
  // Reset counter if >3s since last placeholder (new agent turn)
  if (now - lastPlaceholderTimestamp > 3000) {
    pendingPlaceholderCount = 0;
  }
  lastPlaceholderTimestamp = now;

  const index = pendingPlaceholderCount++;
  if (index === 0) return undefined; // First one goes to viewport center

  const { width } =
    mediaType === "video"
      ? getVideoPlaceholderDimensions(aspectRatio)
      : getPlaceholderDimensions(aspectRatio);

  const center = editor.screenToPage(editor.getViewportScreenCenter());
  return { x: center.x + index * (width + PLACEHOLDER_GAP), y: center.y };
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
    for (const outputIndex of getGenerationTaskPlaceholderIndexes(action)) {
      const position = getNextPlaceholderOffset(editor, action.aspectRatio || "1:1", mediaType);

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
        position,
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
