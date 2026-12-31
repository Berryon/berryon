import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import type { ImageMeta } from "@/lib/image-assets";
import { type UploadTask, useAIStore } from "@/stores/use-ai-store";

interface UploadingShapeInfo {
  id: string;
  screenX: number;
  screenY: number;
  screenWidth: number;
  screenHeight: number;
  task?: UploadTask;
}

function sameUploadingShapes(a: UploadingShapeInfo[], b: UploadingShapeInfo[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.screenX !== y.screenX ||
      x.screenY !== y.screenY ||
      x.screenWidth !== y.screenWidth ||
      x.screenHeight !== y.screenHeight ||
      x.task !== y.task
    ) {
      return false;
    }
  }
  return true;
}

export function UploadingOverlay() {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const percent = new Intl.NumberFormat(i18n.resolvedLanguage, { style: "percent" });
  const uploadTasks = useAIStore((s) => s.uploadTasks);
  const retryUpload = useAIStore((s) => s.retryUpload);
  const cancelUpload = useAIStore((s) => s.cancelUpload);
  const [uploadingShapes, setUploadingShapes] = useState<UploadingShapeInfo[]>([]);
  const hasUploadTasks = uploadTasks.size > 0;

  // Find all shapes that are currently uploading
  const updateUploadingShapes = useCallback(() => {
    if (uploadTasks.size === 0) {
      setUploadingShapes((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const allShapes = editor.getCurrentPageShapes();
    const uploading: UploadingShapeInfo[] = [];

    for (const shape of allShapes) {
      const meta = shape.meta as unknown as ImageMeta;
      if (meta?.source === "uploading" && meta.uploadTaskId) {
        const bounds = editor.getShapePageBounds(shape.id);
        if (bounds) {
          const screenTopLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
          const screenBottomRight = editor.pageToScreen({
            x: bounds.x + bounds.w,
            y: bounds.y + bounds.h,
          });

          // Find the corresponding upload task
          const task = uploadTasks.get(meta.uploadTaskId);

          uploading.push({
            id: shape.id,
            screenX: screenTopLeft.x,
            screenY: screenTopLeft.y,
            screenWidth: screenBottomRight.x - screenTopLeft.x,
            screenHeight: screenBottomRight.y - screenTopLeft.y,
            task,
          });
        }
      }
    }

    setUploadingShapes((prev) => (sameUploadingShapes(prev, uploading) ? prev : uploading));
  }, [editor, uploadTasks]);

  // Only subscribe to tldraw store updates while there are active upload tasks.
  // Eliminates O(N) shape scans + empty-array setState on every pointer move during normal editing.
  useEffect(() => {
    updateUploadingShapes();
    if (!hasUploadTasks) return;

    const dispose = editor.store.listen(() => updateUploadingShapes());
    return () => dispose();
  }, [editor, hasUploadTasks, updateUploadingShapes]);

  const handleRetry = useCallback(
    async (taskId: string) => {
      try {
        await retryUpload(taskId);
      } catch (error) {
        console.error("Retry failed:", error);
      }
    },
    [retryUpload],
  );

  const handleCancel = useCallback(
    (taskId: string, shapeId: string) => {
      cancelUpload(taskId);
      // Also delete the shape from canvas
      editor.deleteShape(shapeId as TLShapeId);
    },
    [cancelUpload, editor],
  );

  if (uploadingShapes.length === 0) {
    return null;
  }

  return (
    <>
      {uploadingShapes.map((shape) => {
        const task = shape.task;
        const isUploading = task?.status === "uploading";
        const isFailed = task?.status === "failed";

        return (
          <div
            key={shape.id}
            className="pointer-events-none fixed z-40 overflow-hidden rounded-xl"
            style={{
              left: shape.screenX,
              top: shape.screenY,
              width: shape.screenWidth,
              height: shape.screenHeight,
            }}
          >
            {/* Frosted-glass overlay */}
            <div className="absolute inset-0 backdrop-blur-xs bg-background/40" />

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              {isUploading && (
                <>
                  <BerryonLoader size="region" label={t("uploadOverlay.uploading")} />
                  <span aria-hidden className="text-xs tabular-nums text-muted-foreground">
                    {percent.format(task.progress / 100)}
                  </span>
                </>
              )}

              {isFailed && task && (
                <>
                  <span className="text-xs font-medium text-destructive">
                    {t("uploadOverlay.uploadFailed")}
                  </span>
                  <div className="pointer-events-auto flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleRetry(task.id)}
                      className="rounded bg-card/90 px-2 py-1 text-xs font-medium text-foreground hover:bg-card"
                    >
                      {t("uploadOverlay.retry")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancel(task.id, shape.id)}
                      className="rounded bg-destructive/90 px-2 py-1 text-xs font-medium text-destructive-foreground hover:bg-destructive"
                    >
                      {t("uploadOverlay.delete")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
