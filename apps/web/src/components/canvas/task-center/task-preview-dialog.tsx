import { CdnImage } from "@/components/common/cdn-image";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { PlacedBox } from "@/lib/image-assets";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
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
import { getGenerationTaskTitle } from "../generation-task-panel-utils";
import type { TaskPreviewState } from "./task-center-types";
import { getAdjacentTaskResult, getTaskResults } from "./task-center-utils";
import { downloadTaskResult, placeTaskResultOnCanvas } from "./task-media-actions";

function PreviewStatusMark({ task }: { task: CanvasGenerationTask }) {
  if (task.status === "failed") {
    return <WarningCircleIcon className="h-10 w-10 text-destructive" />;
  }
  if (task.status === "queued" || task.status === "running") {
    return <SpinnerGapIcon className="h-10 w-10 animate-spin text-muted-foreground" />;
  }
  return task.type === "video_generate" ? (
    <VideoCameraIcon className="h-10 w-10 text-muted-foreground" />
  ) : (
    <ImageIcon className="h-10 w-10 text-muted-foreground" />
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
  const [lastPlacedBox, setLastPlacedBox] = useState<PlacedBox | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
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
  const ResultIcon = result?.mediaType === "video" ? VideoCameraIcon : ImageIcon;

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
        className="flex h-[min(96vh,1180px)] w-[min(98vw,1920px)] items-center justify-center overflow-hidden border border-border bg-popover/95 p-4 text-foreground shadow-[0_28px_70px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:max-w-none"
      >
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-border bg-background">
          <button
            type="button"
            onClick={() => onPreviewChange(null)}
            aria-label={t("rail.preview.close")}
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-background/85 text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon className="h-4 w-4" />
          </button>
          {results.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setAdjacent("previous")}
                aria-label={t("rail.preview.previous")}
                className="absolute left-4 top-1/2 z-20 flex h-14 w-12 -translate-y-1/2 items-center justify-center rounded-2xl bg-background/80 text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CaretLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setAdjacent("next")}
                aria-label={t("rail.preview.next")}
                className="absolute right-4 top-1/2 z-20 flex h-14 w-12 -translate-y-1/2 items-center justify-center rounded-2xl bg-background/80 text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CaretRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          {result ? (
            <div className="relative flex h-full w-full items-center justify-center">
              <div className="absolute left-4 top-4 z-20 inline-flex h-10 min-w-16 items-center justify-center gap-2 rounded-xl bg-background/85 px-3 text-sm font-medium text-foreground shadow-lg backdrop-blur">
                <ResultIcon className="h-4 w-4" />
                {Math.max(0, resultIndex) + 1}
              </div>
              <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 gap-1 rounded-2xl bg-background/90 p-2 shadow-xl backdrop-blur">
                <button
                  type="button"
                  onClick={() => void downloadTaskResult(result, Math.max(0, resultIndex))}
                  aria-label={t("rail.preview.download")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <DownloadSimpleIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handlePlace}
                  disabled={isPlacing}
                  aria-label={t("rail.preview.placeOnCanvas")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PushPinIcon className="h-5 w-5" />
                </button>
              </div>
              {result.mediaType === "video" ? (
                // biome-ignore lint/a11y/useMediaCaption: user-generated AI video has no caption track
                <video
                  src={result.url}
                  controls
                  className="h-full w-full rounded-xl object-contain"
                  crossOrigin="anonymous"
                />
              ) : (
                <CdnImage
                  src={result.url}
                  alt=""
                  className="h-full w-full rounded-xl object-contain"
                />
              )}
            </div>
          ) : task ? (
            <PreviewStatusMark task={task} />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
