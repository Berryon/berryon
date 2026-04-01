import { requestCanvasSave } from "@/lib/canvas-events";
import {
  type ImageMeta,
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
import {
  selectActiveGenerationTaskIds,
  selectGenerationTasks,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { getGenerationTaskResolutionToasts } from "./generation-task-sync-utils";

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeTaskIds = useGenerationTaskStore(useShallow(selectActiveGenerationTaskIds));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const syncBindings = useGenerationTaskStore((state) => state.syncBindings);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const previousTaskStatusesRef = useRef(new Map<string, (typeof tasks)[number]["status"]>());

  useEffect(() => {
    void browseProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, browseProjectTasks]);

  useEffect(() => {
    if (activeTaskIds.length === 0) {
      return;
    }

    const bindings = editor.getCurrentPageShapes().flatMap((shape) => {
      const meta = shape.meta as ImageMeta | undefined;
      if (meta?.source !== "generating" || !meta.taskId) {
        return [];
      }

      return [{ taskId: meta.taskId, shapeId: shape.id }];
    });

    syncBindings(bindings);
  }, [activeTaskIds, editor, syncBindings]);

  useEffect(() => {
    if (activeTaskIds.length === 0) {
      return;
    }

    let isCancelled = false;

    const poll = async () => {
      try {
        if (!isCancelled) {
          await refreshTasks(activeTaskIds);
        }
      } catch (error) {
        console.error("Failed to refresh generation tasks", error);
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
  }, [activeTaskIds, refreshTasks]);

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

      for (const task of tasks) {
        if (task.shapeIds.length === 0) {
          continue;
        }

        if (task.status === "failed" || task.status === "cancelled") {
          for (const shapeId of task.shapeIds) {
            removePlaceholderShape(editor, shapeId);
          }
          clearTaskBindings(task.id);
          didUpdateCanvas = true;
          continue;
        }

        if (
          task.status !== "succeeded" ||
          !task.resultUrl ||
          (!task.resultImageId && !task.resultVideoId)
        ) {
          continue;
        }

        if (task.resultImageId) {
          // Distribute batch results by index when arrays are available
          const urls = task.resultUrls ?? [task.resultUrl].filter(Boolean);
          const ids = task.resultImageIds ?? [task.resultImageId].filter(Boolean);

          for (let i = 0; i < task.shapeIds.length; i++) {
            const shapeId = task.shapeIds[i];
            if (i < urls.length && i < ids.length) {
              await updatePlaceholderWithImage(editor, shapeId, urls[i], ids[i]);
            } else {
              // More shapes than results — remove extra placeholders
              removePlaceholderShape(editor, shapeId);
            }
          }
        } else if (task.resultVideoId) {
          for (const shapeId of task.shapeIds) {
            updatePlaceholderWithVideo(editor, shapeId, task.resultUrl!, task.resultVideoId);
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
