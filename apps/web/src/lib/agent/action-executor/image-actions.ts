/**
 * Generation task agent actions (unified image + video)
 */

import { createPlaceholderShape } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { GenerationTaskSubmittedAction } from "@repo/shared";
import type { Editor } from "tldraw";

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

    // Create placeholder shape on canvas with the real DB taskId
    createPlaceholderShape(editor, {
      taskId: action.taskId,
      aspectRatio: action.aspectRatio || "1:1",
      modelId: "agent",
      modelName: "Agent",
      prompt: action.prompt,
      imageSize: "1K",
      mediaType,
      name: action.name,
    });

    // Register task in the generation task store so GenerationTaskSync starts polling
    const now = new Date().toISOString();
    useGenerationTaskStore.getState().upsertTasks([
      {
        id: action.taskId,
        projectId: "",
        userId: "",
        type: action.mediaType === "video" ? "video_generate" : "image_generate",
        source: "agent",
        status: "queued",
        priority: 0,
        requestPayload: {},
        provider: "",
        providerModel: "",
        providerTaskId: null,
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

    return true;
  } catch (err) {
    console.warn("[Agent] Failed to handle generation_task_submitted:", err);
    return false;
  }
}
