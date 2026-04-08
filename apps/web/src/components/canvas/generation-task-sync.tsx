import { requestCanvasSave } from "@/lib/canvas-events";
import {
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
import { selectGenerationTasks, useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import {
  collectPendingGenerationBindings,
  getGenerationTaskResolutionToasts,
  getResultForBinding,
} from "./generation-task-sync-utils";

const MAX_POLL_FAILURES = 3;

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const previousTaskStatusesRef = useRef(new Map<string, (typeof tasks)[number]["status"]>());
  const consecutiveFailuresRef = useRef(0);
  const refreshCycleKey = tasks
    .map((task) => `${task.id}:${task.status}:${task.updatedAt}`)
    .join("|");

  useEffect(() => {
    void browseProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, browseProjectTasks]);

  useEffect(() => {
    void refreshCycleKey;
    const pendingBindings = collectPendingGenerationBindings(editor.getCurrentPageShapes());
    const pendingTaskIds = [...new Set(pendingBindings.map((binding) => binding.taskId))];
    if (pendingTaskIds.length === 0) {
      return;
    }

    consecutiveFailuresRef.current = 0;
    let isCancelled = false;

    const poll = async () => {
      if (isCancelled) return;
      try {
        await refreshTasks(pendingTaskIds);
        consecutiveFailuresRef.current = 0;
      } catch (error) {
        consecutiveFailuresRef.current += 1;
        console.error(
          `Failed to refresh generation tasks (${consecutiveFailuresRef.current}/${MAX_POLL_FAILURES})`,
          error,
        );
        if (consecutiveFailuresRef.current >= MAX_POLL_FAILURES) {
          window.clearInterval(timer);
        }
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      isCancelled = true;
      window.clearInterval(timer);
    };
  }, [editor, refreshCycleKey, refreshTasks]);

  useEffect(() => {
    const toasts = getGenerationTaskResolutionToasts(tasks, previousTaskStatusesRef.current, {
      imageReady: t("rail.taskResults.imageReady"),
      videoReady: t("rail.taskResults.videoReady"),
      cancelled: t("rail.taskResults.cancelled"),
      imageFailed: t("rail.taskResults.imageFailed"),
      videoFailed: t("rail.taskResults.videoFailed"),
    });

    for (const item of toasts) {
      if (item.status === "failed") {
        toast.error(item.message);
        continue;
      }

      toast.success(item.message);
    }

    previousTaskStatusesRef.current = new Map(tasks.map((task) => [task.id, task.status]));
  }, [t, tasks]);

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

        if (task.status !== "succeeded" || (!task.resultImageId && !task.resultVideoId)) {
          continue;
        }

        for (const binding of bindings) {
          const result = getResultForBinding(task, binding);
          if (!result) {
            removePlaceholderShape(editor, binding.shapeId);
            didUpdateCanvas = true;
            continue;
          }

          if (result.kind === "image") {
            await updatePlaceholderWithImage(
              editor,
              binding.shapeId,
              result.resultUrl,
              result.mediaId,
            );
          } else {
            updatePlaceholderWithVideo(editor, binding.shapeId, result.resultUrl, result.mediaId);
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
