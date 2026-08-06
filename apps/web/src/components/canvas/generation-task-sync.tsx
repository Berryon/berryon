import { requestCanvasSave } from "@/lib/canvas-events";
import { buildCanvasMetaFromTaskResult } from "@/lib/generation-task-canvas-meta";
import type { ImageMeta } from "@/lib/image-assets";
import {
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
import { useAgentStore } from "@/stores/use-agent-store";
import {
  selectActiveGenerationTaskIds,
  selectGenerationTasks,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { getGenerationTaskErrorMessage } from "./generation-task-panel-utils";
import {
  collectPendingGenerationBindings,
  getGenerationTaskPollDelayMs,
  getGenerationTaskResolutionToasts,
  getResultForBinding,
} from "./generation-task-sync-utils";

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeTaskIds = useGenerationTaskStore(useShallow(selectActiveGenerationTaskIds));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const chatHistoryLength = useAgentStore((state) => state.chatHistory.length);
  const previousTaskStatusesRef = useRef(new Map<string, (typeof tasks)[number]["status"]>());
  const consecutiveFailuresRef = useRef(0);

  useEffect(() => {
    void browseProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, browseProjectTasks]);

  useEffect(() => {
    if (activeTaskIds.length === 0) {
      return;
    }

    consecutiveFailuresRef.current = 0;
    let isCancelled = false;
    let timer: number | undefined;

    const poll = async () => {
      if (isCancelled) return;
      try {
        await refreshTasks(activeTaskIds);
        consecutiveFailuresRef.current = 0;
      } catch (error) {
        consecutiveFailuresRef.current += 1;
        console.error(
          `Failed to refresh generation tasks (${consecutiveFailuresRef.current} consecutive failures)`,
          error,
        );
      } finally {
        if (!isCancelled) {
          timer = window.setTimeout(
            () => void poll(),
            getGenerationTaskPollDelayMs(consecutiveFailuresRef.current),
          );
        }
      }
    };

    void poll();

    return () => {
      isCancelled = true;
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [activeTaskIds, refreshTasks]);

  useEffect(() => {
    const shouldBridgeAgentTasks = chatHistoryLength > 0;
    const toasts = getGenerationTaskResolutionToasts(tasks, previousTaskStatusesRef.current, {
      imageReady: t("rail.taskResults.imageReady"),
      videoReady: t("rail.taskResults.videoReady"),
      cancelled: t("rail.taskResults.cancelled"),
      imageFailed: t("rail.taskResults.imageFailed"),
      videoFailed: t("rail.taskResults.videoFailed"),
      contentPolicy: t("errors.generation.contentPolicy"),
    });

    for (const item of toasts) {
      if (item.status === "failed") {
        toast.error(item.message);
        continue;
      }

      toast.success(item.message);
    }

    // Bridge task completion to chat status cards. Matches by taskId so only
    // tasks that already have a chat segment (agent or direct generation) update.
    for (const task of tasks) {
      if (!shouldBridgeAgentTasks) continue;

      if (task.status === "succeeded") {
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          results: task.results ?? undefined,
        });
      } else if (task.status === "failed") {
        const errorMessage = getGenerationTaskErrorMessage(task, {
          contentPolicy: t("errors.generation.contentPolicy"),
        });
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          error: errorMessage || t("rail.taskResults.imageFailed"),
        });
      } else if (
        task.status === "awaiting_submission" ||
        task.status === "cancelled" ||
        task.status === "running" ||
        task.status === "queued"
      ) {
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
        });
      }
    }

    previousTaskStatusesRef.current = new Map(tasks.map((task) => [task.id, task.status]));
  }, [chatHistoryLength, t, tasks]);

  useEffect(() => {
    const resolveTasks = async () => {
      let didUpdateCanvas = false;
      const pendingBindings = collectPendingGenerationBindings(editor.getCurrentPageShapes());
      const bindingsByTaskId = new Map<string, typeof pendingBindings>();

      for (const binding of pendingBindings) {
        const existing = bindingsByTaskId.get(binding.taskId);
        if (existing) {
          existing.push(binding);
        } else {
          bindingsByTaskId.set(binding.taskId, [binding]);
        }
      }

      for (const task of tasks) {
        const bindings = bindingsByTaskId.get(task.id);
        if (!bindings || bindings.length === 0) {
          continue;
        }

        if (task.status === "failed" || task.status === "cancelled") {
          for (const binding of bindings) {
            removePlaceholderShape(editor, binding.shapeId);
          }
          clearTaskBindings(task.id);
          didUpdateCanvas = true;
          continue;
        }

        if (task.status !== "succeeded" || !task.results || task.results.length === 0) {
          continue;
        }

        for (const binding of bindings) {
          const result = getResultForBinding(task, binding);
          if (!result) {
            removePlaceholderShape(editor, binding.shapeId);
            didUpdateCanvas = true;
            continue;
          }

          const shape = editor.getShape(binding.shapeId as TLShapeId);
          const currentMeta = shape?.meta as ImageMeta | undefined;
          const taskResult = task.results[binding.outputIndex];
          const resolvedMeta = taskResult
            ? buildCanvasMetaFromTaskResult(task, {
                result: taskResult,
                outputIndex: binding.outputIndex,
                name: currentMeta?.name ?? "",
              })
            : undefined;

          if (result.kind === "image") {
            await updatePlaceholderWithImage(
              editor,
              binding.shapeId,
              result.resultUrl,
              result.mediaId,
              resolvedMeta,
            );
          } else {
            updatePlaceholderWithVideo(
              editor,
              binding.shapeId,
              result.resultUrl,
              result.mediaId,
              resolvedMeta,
            );
          }
        }

        clearTaskBindings(task.id);
        didUpdateCanvas = true;
      }

      if (didUpdateCanvas) {
        requestCanvasSave();
      }
    };

    void resolveTasks();
  }, [clearTaskBindings, editor, tasks]);

  return null;
}
