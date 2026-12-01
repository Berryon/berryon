/**
 * Generation task agent actions (unified image + video)
 */

import type { GenerationTaskSubmittedAction } from "@repo/shared";
import type { Editor } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { hasAppliedDecomposeTask, prepareAgentDecomposition } from "@/lib/decompose-canvas-task";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { bindBoardSlot } from "./brand-board";
import { getGenerationTaskPlaceholderIndexes } from "./generation-task-placeholder-indexes";

const PLACEHOLDER_GAP = 24;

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
    const taskStore = useGenerationTaskStore.getState();
    const isDecomposing = action.operation === "decompose";
    const existing = taskStore.tasks.get(action.taskId);
    if (action.boardId || action.slotId) {
      if (
        !action.boardId ||
        !action.slotId ||
        taskStore.currentProjectId !== action.projectId ||
        useAgentStore.getState().editorRef !== editor ||
        !bindBoardSlot(editor, action.boardId, action.slotId, action.taskId)
      )
        return false;
      requestCanvasSave();
      if (existing) return true;
    } else if (isDecomposing) {
      if (
        taskStore.currentProjectId !== action.projectId ||
        useAgentStore.getState().editorRef !== editor
      )
        return false;
      const status = existing?.status ?? action.status;
      if (
        !taskStore.decomposeContext.has(action.taskId) &&
        !hasAppliedDecomposeTask(editor, action.taskId) &&
        status !== "failed" &&
        status !== "cancelled"
      ) {
        try {
          taskStore.setDecomposeContext(
            action.taskId,
            prepareAgentDecomposition(
              editor,
              action.taskId,
              action.sourceShapeId,
              status !== "succeeded",
              action.aspectRatio,
            ),
          );
        } catch (error) {
          console.warn("[Agent] Will recover decomposition from task status:", error);
        }
      }
      if (existing) return true;
    } else {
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
          artifactIntent: action.artifactIntent,
          supersedesShapeIds: action.supersedesShapeIds,
          position: {
            x: layout.x + outputIndex * (layout.width + PLACEHOLDER_GAP),
            y: layout.y + layout.height / 2,
            anchorLeft: true,
          },
        });
      }
      requestCanvasSave();
    }

    // Register task in the generation task store so GenerationTaskSync starts polling.
    // projectId comes from the SSE event payload (set by the backend).
    const now = new Date().toISOString();
    taskStore.upsertTasks([
      {
        id: action.taskId,
        projectId: action.projectId,
        userId: "",
        type: action.mediaType === "video" ? "video_generate" : "image_generate",
        source: "agent",
        status: action.status ?? "queued",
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
        // A persisted task received after SSE can have an earlier server timestamp.
        updatedAt: isDecomposing || action.boardId ? new Date(0).toISOString() : now,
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
