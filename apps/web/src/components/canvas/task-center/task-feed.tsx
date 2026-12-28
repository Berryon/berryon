import {
  ArrowClockwiseIcon,
  DownloadSimpleIcon,
  FilmSlateIcon,
  ImageIcon,
  PackageIcon,
  PushPinIcon,
  TrashIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { useConfirm } from "@/components/common/dialogs";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTaskCancellable } from "@/hooks/use-task-cancellable";
import type { PlacedBox } from "@/lib/image-assets";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  getGenerationTaskModelDisplay,
  getGenerationTaskRawPrompt,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  isGenerationTaskSubmissionUnknown,
} from "../generation-task-panel-utils";
import { TaskParamChips, TaskPromptSummary } from "./task-card-details";
import type { TaskPreviewState, TaskResult } from "./task-center-types";
import {
  getTaskActivityTimestamp,
  getTaskFeedGroups,
  getTaskResults,
  relativeTime,
} from "./task-center-utils";
import {
  downloadAllTaskResults,
  downloadTaskResult,
  placeTaskResultOnCanvas,
} from "./task-media-actions";
import { TaskPreviewDialog } from "./task-preview-dialog";

function TaskStatusMark({ task }: { task: CanvasGenerationTask }) {
  if (isGenerationTaskSubmissionUnknown(task)) {
    return <WarningCircleIcon className="h-5 w-5 text-destructive" />;
  }
  if (task.status === "failed") {
    return <WarningCircleIcon className="h-5 w-5 text-destructive" />;
  }
  if (task.status === "queued" || task.status === "running") {
    return <BerryonLoader size="region" />;
  }
  return task.type === "video_generate" ? (
    <VideoCameraIcon className="h-5 w-5 text-muted-foreground" />
  ) : (
    <ImageIcon className="h-5 w-5 text-muted-foreground" />
  );
}

function EmptyMediaTile({ task }: { task: CanvasGenerationTask }) {
  return (
    <div className="flex min-h-[300px] items-center justify-center rounded-lg border border-border bg-muted/35 sm:min-h-[360px]">
      <TaskStatusMark task={task} />
    </div>
  );
}

function TaskMediaActionButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onClick();
          }}
          disabled={disabled}
          aria-label={label}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function TaskMediaTile({
  result,
  index,
  resultCount,
  onOpen,
  onDownload,
  onPlace,
  isPlacing,
}: {
  result: TaskResult;
  index: number;
  resultCount: number;
  onOpen: () => void;
  onDownload: () => void;
  onPlace: () => void;
  isPlacing: boolean;
}) {
  const { t } = useTranslation("canvas");
  const Icon = result.mediaType === "video" ? FilmSlateIcon : ImageIcon;
  const isSingleResult = resultCount === 1;

  return (
    <div
      className={
        isSingleResult
          ? "group relative min-w-0 w-fit max-w-full overflow-hidden rounded-lg"
          : "group relative min-w-0 overflow-hidden rounded-lg"
      }
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("rail.taskCenter.openPreview", { index: index + 1 })}
        className={
          isSingleResult
            ? "inline-flex max-w-full overflow-hidden rounded-lg bg-muted/30 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            : "block w-full overflow-hidden rounded-lg bg-muted/30 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        }
      >
        <MediaThumbnail
          src={result.url}
          mediaType={result.mediaType}
          coverSrc={result.coverUrl}
          imagePreset="preview"
          videoPreset="assetCard"
          alt=""
          className={
            isSingleResult
              ? "block h-auto max-h-[min(42vh,420px)] max-w-full w-auto"
              : "block h-auto w-full"
          }
          loading="lazy"
          decoding="async"
        />
      </button>
      <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/70 px-2 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm">
        <Icon className="h-3.5 w-3.5" />
        {index + 1}
      </span>
      <div className="pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 -translate-y-1 gap-1 rounded-xl bg-background/90 p-1.5 opacity-0 shadow-lg backdrop-blur-sm transition-all group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100">
        <TaskMediaActionButton label={t("rail.preview.download")} onClick={onDownload}>
          <DownloadSimpleIcon className="h-4 w-4" />
        </TaskMediaActionButton>
        <TaskMediaActionButton
          label={t("rail.preview.placeOnCanvas")}
          onClick={onPlace}
          disabled={isPlacing}
        >
          <PushPinIcon className="h-4 w-4" />
        </TaskMediaActionButton>
      </div>
    </div>
  );
}

function getTaskMediaGridClass(resultCount: number) {
  if (resultCount > 2) {
    return "mt-3 grid max-w-[1280px] grid-cols-2 items-start gap-1.5 xl:grid-cols-4";
  }
  if (resultCount === 2) {
    return "mt-3 grid max-w-[920px] items-start gap-1.5 md:grid-cols-2";
  }
  return "mt-3 grid max-w-[520px] items-start gap-1.5";
}

function TaskFeedCard({
  task,
  onOpenPreview,
}: {
  task: CanvasGenerationTask;
  onOpenPreview: (taskId: string, mediaId: string | null) => void;
}) {
  const { t, i18n } = useTranslation("canvas");
  const editor = useEditor();
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const deleteTasks = useGenerationTaskStore((state) => state.deleteTasks);
  const confirm = useConfirm();
  const runningCancelEligible = useTaskCancellable(task);
  const [lastPlacedBox, setLastPlacedBox] = useState<PlacedBox | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [placingMediaId, setPlacingMediaId] = useState<string | null>(null);
  const results = getTaskResults(task);
  const title = getGenerationTaskTitle(task, {
    upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
    angle: t("rail.taskDetail.labels.angle"),
    bgRemove: t("rail.taskDetail.labels.bgRemove"),
    vectorize: t("rail.taskDetail.labels.vectorize"),
    expand: t("rail.taskDetail.labels.expand"),
    untitled: t("rail.taskDetail.labels.untitled"),
  });
  const prompt = getGenerationTaskRawPrompt(task) ?? "";
  const statusLabel = t(getGenerationTaskStatusKey(task), {
    defaultValue: getGenerationTaskStatusLabel(task.status),
  });
  const isSubmissionUnknown = isGenerationTaskSubmissionUnknown(task);
  const canRetry = task.status === "failed" || task.status === "cancelled";
  const canCancel = task.status === "queued" || runningCancelEligible;
  const canDelete =
    task.status === "succeeded" || task.status === "failed" || task.status === "cancelled";

  const handleDownloadAll = async () => {
    if (results.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const { success, failedCount } = await downloadAllTaskResults({ task, title, results });
      if (!success) toast.error(t("rail.preview.downloadAllFailed"));
      else if (failedCount > 0)
        toast.warning(t("rail.preview.downloadAllPartial", { failedCount }));
      else toast.success(t("rail.preview.downloadAllSuccess"));
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handlePlaceResult = async (result: TaskResult, index: number) => {
    if (placingMediaId) return;
    setPlacingMediaId(result.mediaId);
    try {
      const placed = await placeTaskResultOnCanvas({
        editor,
        task,
        result,
        outputIndex: index,
        title,
        lastPlacedBox,
      });
      setLastPlacedBox(placed);
      toast.success(t("rail.taskActions.applySuccess"));
    } catch (error) {
      console.error("Failed to place task result on canvas", error);
      toast.error(t("rail.taskActions.applyFailed"));
    } finally {
      setPlacingMediaId(null);
    }
  };

  const handleMutateTask = async () => {
    if (isMutating) return;
    setIsMutating(true);
    try {
      if (canRetry) {
        await retryTasks([task.id]);
        toast.success(t("rail.taskCenter.retryRequested"));
      } else if (canCancel) {
        const cancelled = await cancelTasks([task.id]);
        if (cancelled.some((item) => item.id === task.id)) {
          toast.success(t("rail.taskCenter.cancelRequested"));
        } else {
          toast.warning(t("rail.taskCenter.cancelUnavailable"));
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.requestFailed"));
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!canDelete || isDeleting) return;

    const ok = await confirm({
      title: t("rail.taskCenter.deleteConfirm.title"),
      description: t("rail.taskCenter.deleteConfirm.description"),
      confirmText: t("rail.taskCenter.deleteConfirm.confirm"),
      cancelText: t("rail.taskCenter.deleteConfirm.cancel"),
      tone: "destructive",
    });
    if (!ok) return;

    let didDelete = false;
    setIsDeleting(true);
    try {
      const deletedTaskIds = await deleteTasks([task.id]);
      didDelete = deletedTaskIds.includes(task.id);
      if (didDelete) {
        toast.success(t("rail.taskCenter.deleteSuccess"));
      } else {
        toast.error(t("rail.taskCenter.deleteUnavailable"));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.deleteFailed"));
    } finally {
      if (!didDelete) {
        setIsDeleting(false);
      }
    }
  };

  return (
    <article className="rounded-xl border border-border bg-card/70 p-4">
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <TaskPromptSummary title={title} prompt={prompt} className="max-w-5xl" />
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground lg:justify-end">
          <span className={isSubmissionUnknown ? "text-destructive" : undefined}>
            {statusLabel}
          </span>
          <span>{getGenerationTaskModelDisplay(task)}</span>
          <span>{relativeTime(getTaskActivityTimestamp(task), i18n.resolvedLanguage ?? "en")}</span>
          {results.length > 0 ? (
            <span>{t("rail.taskCenter.resultCount", { count: results.length })}</span>
          ) : null}
        </div>
      </div>
      {isSubmissionUnknown ? (
        <p className="mt-2 text-xs leading-5 text-destructive">{t("rail.submissionUnknown")}</p>
      ) : null}
      <TaskParamChips task={task} className="mt-2" />
      <div className={getTaskMediaGridClass(results.length)}>
        {results.length > 0 ? (
          results.map((result, index) => (
            <TaskMediaTile
              key={result.mediaId}
              result={result}
              index={index}
              resultCount={results.length}
              onOpen={() => onOpenPreview(task.id, result.mediaId)}
              onDownload={() => void downloadTaskResult(result, index)}
              onPlace={() => void handlePlaceResult(result, index)}
              isPlacing={placingMediaId === result.mediaId}
            />
          ))
        ) : (
          <EmptyMediaTile task={task} />
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {results.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenPreview(task.id, results[0]?.mediaId ?? null)}
            >
              {t("rail.taskCenter.previewBatch")}
            </Button>
          ) : null}
          {canRetry || canCancel ? (
            <Button variant="ghost" size="sm" onClick={handleMutateTask} disabled={isMutating}>
              {canRetry ? (
                <ArrowClockwiseIcon className="h-3.5 w-3.5" />
              ) : (
                <XIcon className="h-3.5 w-3.5" />
              )}
              {canRetry ? t("rail.taskActions.retry") : t("rail.taskActions.cancel")}
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDeleteTask}
              disabled={isDeleting}
              className="text-destructive hover:text-destructive"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              {t("rail.taskActions.delete")}
            </Button>
          ) : null}
        </div>
        {results.length > 1 ? (
          <Button variant="ghost" size="sm" onClick={handleDownloadAll} disabled={isDownloadingAll}>
            <PackageIcon className="h-3.5 w-3.5" />
            {t("rail.preview.downloadAll", { count: results.length })}
          </Button>
        ) : null}
      </div>
    </article>
  );
}

export function TaskFeed({
  tasks,
  initialTaskId,
  initialMediaId,
}: {
  tasks: CanvasGenerationTask[];
  initialTaskId?: string | null;
  initialMediaId?: string | null;
}) {
  const { t } = useTranslation("canvas");
  const [preview, setPreview] = useState<TaskPreviewState | null>(null);
  const handledInitialPreviewRef = useRef<string | null>(null);
  const groups = useMemo(() => getTaskFeedGroups(tasks), [tasks]);

  const openPreview = useCallback((taskId: string, mediaId: string | null) => {
    setPreview({ taskId, mediaId });
  }, []);

  useEffect(() => {
    if (!initialTaskId || !initialMediaId) return;
    const previewKey = `${initialTaskId}:${initialMediaId}`;
    if (handledInitialPreviewRef.current === previewKey) return;
    const task = tasks.find((candidate) => candidate.id === initialTaskId);
    const mediaExists = task?.results?.some((result) => result.mediaId === initialMediaId);
    if (!mediaExists) return;
    handledInitialPreviewRef.current = previewKey;
    setPreview({ taskId: initialTaskId, mediaId: initialMediaId });
  }, [initialMediaId, initialTaskId, tasks]);

  if (tasks.length === 0) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-6 text-center">
        <div>
          <div className="text-sm font-medium text-foreground">
            {t("rail.taskCenter.emptyTitle")}
          </div>
          <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            {t("rail.taskCenter.emptyDescription")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={160}>
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.key} className="space-y-3">
            <h3 className="px-1 text-lg font-semibold text-foreground">
              {t(`rail.taskCenter.groups.${group.key}`)}
            </h3>
            {group.tasks.map((task) => (
              <TaskFeedCard key={task.id} task={task} onOpenPreview={openPreview} />
            ))}
          </section>
        ))}
      </div>
      <TaskPreviewDialog tasks={tasks} preview={preview} onPreviewChange={setPreview} />
    </TooltipProvider>
  );
}
