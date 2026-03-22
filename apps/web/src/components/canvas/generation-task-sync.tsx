import { aiImageKeys, useProjectImages } from "@/hooks/use-ai-images";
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
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { getGenerationTaskResolutionToasts } from "./generation-task-sync-utils";

const PROJECT_IMAGE_FETCH_LIMIT = 100;
const PROJECT_TASK_HISTORY_LIMIT = 20;

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const queryClient = useQueryClient();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeTaskIds = useGenerationTaskStore(useShallow(selectActiveGenerationTaskIds));
  const recoverProjectTasks = useGenerationTaskStore((state) => state.recoverProjectTasks);
  const recoverProjectHistory = useGenerationTaskStore((state) => state.recoverProjectHistory);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const syncBindings = useGenerationTaskStore((state) => state.syncBindings);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const previousTaskStatusesRef = useRef(new Map<string, (typeof tasks)[number]["status"]>());
  const { data: projectImagesData, refetch: refetchProjectImages } = useProjectImages(
    projectId,
    1,
    PROJECT_IMAGE_FETCH_LIMIT,
  );

  useEffect(() => {
    void Promise.all([
      recoverProjectTasks(projectId),
      recoverProjectHistory(projectId, PROJECT_TASK_HISTORY_LIMIT),
    ]).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, recoverProjectHistory, recoverProjectTasks]);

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

  const imagesById = useMemo(
    () => new Map((projectImagesData?.images ?? []).map((image) => [image.id, image])),
    [projectImagesData?.images],
  );

  useEffect(() => {
    const hasPendingResolvedAssets = tasks.some(
      (task) =>
        task.shapeIds.length > 0 &&
        task.status === "succeeded" &&
        ((task.resultImageId && !imagesById.has(task.resultImageId)) ||
          (task.resultVideoId && !imagesById.has(task.resultVideoId))),
    );

    if (!hasPendingResolvedAssets) {
      return;
    }

    void queryClient.invalidateQueries({
      queryKey: aiImageKeys.project(projectId),
    });
    void refetchProjectImages();
  }, [imagesById, projectId, queryClient, refetchProjectImages, tasks]);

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

        if (task.status !== "succeeded") {
          continue;
        }

        if (task.resultImageId) {
          const image = imagesById.get(task.resultImageId);
          if (!image) {
            continue;
          }

          for (const shapeId of task.shapeIds) {
            await updatePlaceholderWithImage(editor, shapeId, image.r2Url, image.id);
          }
          clearTaskBindings(task.id);
          didUpdateCanvas = true;
          continue;
        }

        if (task.resultVideoId) {
          const video = imagesById.get(task.resultVideoId);
          if (!video) {
            continue;
          }

          for (const shapeId of task.shapeIds) {
            updatePlaceholderWithVideo(editor, shapeId, video.r2Url, video.id);
          }
          clearTaskBindings(task.id);
          didUpdateCanvas = true;
        }
      }

      if (didUpdateCanvas) {
        requestCanvasSave();
      }
    };

    void resolveTasks();
  }, [clearTaskBindings, editor, imagesById, tasks]);

  return null;
}
