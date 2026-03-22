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
import { useEffect, useMemo } from "react";
import { useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";

const PROJECT_IMAGE_FETCH_LIMIT = 100;

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const queryClient = useQueryClient();
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const activeTaskIds = useGenerationTaskStore(useShallow(selectActiveGenerationTaskIds));
  const recoverProjectTasks = useGenerationTaskStore((state) => state.recoverProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const syncBindings = useGenerationTaskStore((state) => state.syncBindings);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const { data: projectImagesData, refetch: refetchProjectImages } = useProjectImages(
    projectId,
    1,
    PROJECT_IMAGE_FETCH_LIMIT,
  );

  useEffect(() => {
    void recoverProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, recoverProjectTasks]);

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
