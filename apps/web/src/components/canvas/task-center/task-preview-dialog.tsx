import { CdnImage } from "@/components/common/cdn-image";
import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { PlacedBox } from "@/lib/image-assets";
import { cn } from "@/lib/utils";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  ArrowClockwiseIcon,
  CaretLeftIcon,
  CaretRightIcon,
  DownloadSimpleIcon,
  ImageIcon,
  PushPinIcon,
  SpinnerGapIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import {
  getGenerationTaskModelDisplay,
  getGenerationTaskRawPrompt,
  getGenerationTaskTitle,
} from "../generation-task-panel-utils";
import type { TaskPreviewState } from "./task-center-types";
import { getAdjacentTaskResult, getReadableTaskParams, getTaskResults } from "./task-center-utils";
import { downloadTaskResult, placeTaskResultOnCanvas } from "./task-media-actions";

function PreviewStatusMark({ task }: { task: CanvasGenerationTask }) {
  if (task.status === "failed") {
    return <WarningCircleIcon className="h-8 w-8 text-destructive" />;
  }
  if (task.status === "queued" || task.status === "running") {
    return <SpinnerGapIcon className="h-8 w-8 animate-spin text-muted-foreground" />;
  }
  return task.type === "video_generate" ? (
    <VideoCameraIcon className="h-8 w-8 text-muted-foreground" />
  ) : (
    <ImageIcon className="h-8 w-8 text-muted-foreground" />
  );
}

export function TaskPreviewDialog({
  tasks,
  preview,
  onPreviewChange,
}: {
  tasks: CanvasGenerationTask[];
  preview: TaskPreviewState | null;
  onPreviewChange: (preview: TaskPreviewState | null) => void;
}) {
  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const [lastPlacedBox, setLastPlacedBox] = useState<PlacedBox | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const task = preview
    ? (tasks.find((candidate) => candidate.id === preview.taskId) ?? null)
    : null;
  const results = task ? getTaskResults(task) : [];
  const result = task
    ? (results.find((candidate) => candidate.mediaId === preview?.mediaId) ?? results[0] ?? null)
    : null;
  const resultIndex = result
    ? results.findIndex((candidate) => candidate.mediaId === result.mediaId)
    : -1;
  const title = task
    ? getGenerationTaskTitle(task, {
        upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
        bgRemove: t("rail.taskDetail.labels.bgRemove"),
        untitled: t("rail.taskDetail.labels.untitled"),
      })
    : "";
  const prompt = task ? (getGenerationTaskRawPrompt(task) ?? title) : "";
  const params = task ? getReadableTaskParams(task) : [];

  useEffect(() => {
    if (!preview || !task) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onPreviewChange(null);
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onPreviewChange, preview, task]);

  const setAdjacent = (direction: "next" | "previous") => {
    if (!task || !result) return;
    const adjacent = getAdjacentTaskResult(task, result.mediaId, direction);
    onPreviewChange(adjacent ? { taskId: task.id, mediaId: adjacent.mediaId } : preview);
  };

  const handlePlace = async () => {
    if (!task || !result || isPlacing) return;
    setIsPlacing(true);
    try {
      const placed = await placeTaskResultOnCanvas({
        editor,
        task,
        result,
        outputIndex: Math.max(0, resultIndex),
        title,
        lastPlacedBox,
      });
      setLastPlacedBox(placed);
      toast.success(t("rail.taskActions.applySuccess"));
    } catch (error) {
      console.error("Failed to place task result on canvas", error);
      toast.error(t("rail.taskActions.applyFailed"));
    } finally {
      setIsPlacing(false);
    }
  };

  const handleRetry = async () => {
    if (!task || task.status !== "failed" || isRetrying) return;
    setIsRetrying(true);
    try {
      await retryTasks([task.id]);
      toast.success(t("rail.taskCenter.retryRequested"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.retryFailed"));
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <Dialog open={Boolean(preview && task)} onOpenChange={(open) => !open && onPreviewChange(null)}>
      <DialogContent
        hideCloseButton
        srTitle={t("rail.preview.a11yTitle")}
        srDescription={t("rail.preview.a11yDescription")}
        onKeyDownCapture={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onPreviewChange(null);
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onPreviewChange(null);
        }}
        style={{ zIndex: 500 }}
        className="grid h-[min(92vh,900px)] w-[min(96vw,1440px)] grid-cols-[minmax(0,1fr)_360px] gap-4 overflow-hidden border border-border bg-popover/95 p-4 text-foreground shadow-[0_28px_70px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:max-w-none max-lg:grid-cols-1"
      >
        <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
          <button
            type="button"
            onClick={() => onPreviewChange(null)}
            aria-label={t("rail.preview.close")}
            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg bg-background/80 text-foreground backdrop-blur hover:bg-accent"
          >
            <XIcon className="h-4 w-4" />
          </button>
          {results.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setAdjacent("previous")}
                aria-label={t("rail.preview.previous")}
                className="absolute left-3 top-1/2 z-10 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-background/80 text-foreground backdrop-blur hover:bg-accent"
              >
                <CaretLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setAdjacent("next")}
                aria-label={t("rail.preview.next")}
                className="absolute right-3 top-1/2 z-10 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-background/80 text-foreground backdrop-blur hover:bg-accent"
              >
                <CaretRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          {result?.mediaType === "video" ? (
            // biome-ignore lint/a11y/useMediaCaption: user-generated AI video has no caption track
            <video
              src={result.url}
              controls
              className="max-h-full max-w-full rounded-lg"
              crossOrigin="anonymous"
            />
          ) : result ? (
            <CdnImage
              src={result.url}
              alt=""
              className="max-h-full max-w-full rounded-lg object-contain"
            />
          ) : task ? (
            <PreviewStatusMark task={task} />
          ) : null}
        </div>
        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-card/70 p-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {t("rail.taskCenter.previewTitle", { count: results.length })}
            </div>
            <p className="mt-3 text-sm font-medium leading-6 text-foreground">{prompt}</p>
            {task ? (
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>{getGenerationTaskModelDisplay(task)}</span>
                {params.map((param) => (
                  <span key={`${param.labelKey}-${param.value}`}>{param.value}</span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {result ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void downloadTaskResult(result, Math.max(0, resultIndex))}
                >
                  <DownloadSimpleIcon className="h-3.5 w-3.5" />
                  {t("rail.preview.download")}
                </Button>
                <Button size="sm" onClick={handlePlace} disabled={isPlacing}>
                  <PushPinIcon className="h-3.5 w-3.5" />
                  {t("rail.preview.placeOnCanvas")}
                </Button>
              </>
            ) : null}
            {task?.status === "failed" ? (
              <Button size="sm" onClick={handleRetry} disabled={isRetrying}>
                <ArrowClockwiseIcon className="h-3.5 w-3.5" />
                {t("rail.taskDetail.action.retry")}
              </Button>
            ) : null}
          </div>
          {results.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {results.map((candidate, index) => (
                <button
                  type="button"
                  key={candidate.mediaId}
                  onClick={() =>
                    task && onPreviewChange({ taskId: task.id, mediaId: candidate.mediaId })
                  }
                  aria-label={t("rail.preview.counter", {
                    current: index + 1,
                    total: results.length,
                  })}
                  className={cn(
                    "relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    candidate.mediaId === result?.mediaId
                      ? "border-foreground"
                      : "border-transparent",
                  )}
                >
                  <CdnMediaPreview
                    src={candidate.url}
                    mediaType={candidate.mediaType}
                    imagePreset="thumb"
                    videoPreset="thumb"
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </aside>
      </DialogContent>
    </Dialog>
  );
}
