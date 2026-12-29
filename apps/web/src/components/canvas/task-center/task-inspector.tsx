import {
  ArrowClockwiseIcon,
  CopyIcon,
  DownloadSimpleIcon,
  ImageIcon,
  PackageIcon,
  PushPinIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { formatCostUsd } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import { useTaskCancellable } from "@/hooks/use-task-cancellable";
import { useBillingEnabled } from "@/lib/billing-display";
import type { PlacedBox } from "@/lib/image-assets";
import { cn } from "@/lib/utils";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  getGenerationTaskErrorMessage,
  getGenerationTaskModelDisplay,
  getGenerationTaskRawPrompt,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  isGenerationTaskSubmissionUnknown,
} from "../generation-task-panel-utils";
import type { TaskResult } from "./task-center-types";
import {
  getReadableTaskParams,
  getTaskMoodboardSnapshot,
  getTaskResult,
  getTaskResultAspectRatio,
  getTaskResults,
} from "./task-center-utils";
import {
  downloadAllTaskResults,
  downloadTaskResult,
  placeTaskResultOnCanvas,
} from "./task-media-actions";

function SectionHeader({ label, actions }: { label: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {actions}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 text-[12px]">
      <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 truncate font-mono text-foreground">{value}</dd>
    </div>
  );
}

function StatusBadge({ task }: { task: CanvasGenerationTask }) {
  const { t } = useTranslation("canvas");
  const isFailed = task.status === "failed";
  const isSubmissionUnknown = isGenerationTaskSubmissionUnknown(task);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground",
        (isFailed || isSubmissionUnknown) && "border-destructive/40 text-destructive",
      )}
    >
      {isFailed || isSubmissionUnknown ? (
        <WarningCircleIcon className="h-3 w-3" />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
      )}
      {t(getGenerationTaskStatusKey(task), {
        defaultValue: getGenerationTaskStatusLabel(task.status),
      })}
    </span>
  );
}

function PreviewStage({ task, result }: { task: CanvasGenerationTask; result: TaskResult | null }) {
  if (result?.mediaType === "image") {
    return (
      <CdnImage
        key={result.url}
        src={result.url}
        alt=""
        className="max-h-full max-w-full rounded-lg object-contain"
      />
    );
  }

  if (result?.mediaType === "video") {
    return (
      // biome-ignore lint/a11y/useMediaCaption: user-generated AI video has no caption track
      <video
        key={result.url}
        src={result.url}
        controls
        className="max-h-full max-w-full rounded-lg"
        crossOrigin="anonymous"
      />
    );
  }

  if (task.status === "failed" || isGenerationTaskSubmissionUnknown(task)) {
    return <WarningCircleIcon className="h-10 w-10 text-destructive" />;
  }

  if (task.status === "queued" || task.status === "running") {
    return <BerryonLoader size="region" />;
  }

  const Icon = task.type === "video_generate" ? VideoCameraIcon : ImageIcon;
  return <Icon className="h-10 w-10 text-muted-foreground" />;
}

export function TaskInspector({
  task,
  mediaId,
  showCanvasActions,
  onSelectMedia,
}: {
  task: CanvasGenerationTask | null;
  mediaId: string | null;
  showCanvasActions: boolean;
  onSelectMedia: (mediaId: string) => void;
}) {
  const { t } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const editor = useEditor();
  const runningCancelEligible = useTaskCancellable(task ?? undefined);
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const [lastPlacedBox, setLastPlacedBox] = useState<PlacedBox | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  const results = task ? getTaskResults(task) : [];
  const selectedResult = task ? (getTaskResult(task, mediaId) ?? results[0] ?? null) : null;
  const selectedIndex = selectedResult
    ? results.findIndex((result) => result.mediaId === selectedResult.mediaId)
    : -1;
  const title = useMemo(() => {
    if (!task) return "";
    return getGenerationTaskTitle(task, {
      upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
      angle: t("rail.taskDetail.labels.angle"),
      bgRemove: t("rail.taskDetail.labels.bgRemove"),
      vectorize: t("rail.taskDetail.labels.vectorize"),
      expand: t("rail.taskDetail.labels.expand"),
      untitled: t("rail.taskDetail.labels.untitled"),
    });
  }, [task, t]);
  const prompt = task ? (getGenerationTaskRawPrompt(task) ?? "") : "";
  const params = task ? getReadableTaskParams(task) : [];
  const moodboard = task ? getTaskMoodboardSnapshot(task) : null;
  const errorMessage = task
    ? getGenerationTaskErrorMessage(task, {
        contentPolicy: t("errors.generation.contentPolicy"),
        outputPolicy: t("errors.generation.outputPolicy"),
        deliveryTimeout: t("rail.deliveryTimeout"),
        cancelled: t("rail.taskResults.cancelled"),
        failed: t("errors.generation.failed"),
      })
    : "";
  const canRetry = task?.status === "failed" || task?.status === "cancelled";
  const canCancel = task?.status === "queued" || runningCancelEligible;
  const hasInspectorActions = Boolean(selectedResult) || canRetry;

  const copyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      // clipboard API can fail in insecure contexts
    }
  };

  const handlePlace = async () => {
    if (!task || !selectedResult || isPlacing) return;
    setIsPlacing(true);
    try {
      const placed = await placeTaskResultOnCanvas({
        editor,
        task,
        result: selectedResult,
        outputIndex: Math.max(0, selectedIndex),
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

  const handleDownloadAll = async () => {
    if (!task || results.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const { success, failedCount } = await downloadAllTaskResults({ task, title, results });
      if (!success) {
        toast.error(t("rail.preview.downloadAllFailed"));
      } else if (failedCount > 0) {
        toast.warning(t("rail.preview.downloadAllPartial", { failedCount }));
      } else {
        toast.success(t("rail.preview.downloadAllSuccess"));
      }
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleRetry = async () => {
    if (!task || isRetrying) return;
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

  const handleCancel = async () => {
    if (!task || isCancelling) return;
    setIsCancelling(true);
    try {
      const cancelled = await cancelTasks([task.id]);
      if (cancelled.some((item) => item.id === task.id)) {
        toast.success(t("rail.taskCenter.cancelRequested"));
      } else {
        toast.warning(t("rail.taskCenter.cancelUnavailable"));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.cancelFailed"));
    } finally {
      setIsCancelling(false);
    }
  };

  if (!task) {
    return (
      <aside className="flex min-h-64 items-center justify-center rounded-lg border border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
        {t("rail.taskCenter.noSelection")}
      </aside>
    );
  }

  return (
    <aside className="flex min-h-0 w-full flex-col overflow-hidden rounded-lg border border-border bg-card/70 lg:w-[clamp(440px,34vw,560px)]">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-medium leading-5 text-foreground">{title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge task={task} />
              <span className="text-[11px] text-muted-foreground">
                {getGenerationTaskModelDisplay(task)}
              </span>
            </div>
            {isGenerationTaskSubmissionUnknown(task) ? (
              <p className="mt-2 max-w-md text-xs leading-5 text-destructive">
                {t("rail.submissionUnknown")}
              </p>
            ) : null}
          </div>
          {canCancel ? (
            <Button variant="ghost" size="sm" onClick={handleCancel} disabled={isCancelling}>
              <XIcon className="h-3.5 w-3.5" />
              {t("rail.taskActions.cancel")}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {hasInspectorActions ? (
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-sm">
            {selectedResult ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void downloadTaskResult(selectedResult, Math.max(0, selectedIndex))}
              >
                <DownloadSimpleIcon className="h-3.5 w-3.5" />
                {t("rail.preview.download")}
              </Button>
            ) : null}
            {results.length > 1 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDownloadAll}
                disabled={isDownloadingAll}
              >
                <PackageIcon className="h-3.5 w-3.5" />
                {t("rail.preview.downloadAll", { count: results.length })}
              </Button>
            ) : null}
            {showCanvasActions && selectedResult ? (
              <Button size="sm" onClick={handlePlace} disabled={isPlacing}>
                <PushPinIcon className="h-3.5 w-3.5" />
                {t("rail.preview.placeOnCanvas")}
              </Button>
            ) : null}
            {canRetry ? (
              <Button size="sm" onClick={handleRetry} disabled={isRetrying}>
                <ArrowClockwiseIcon className="h-3.5 w-3.5" />
                {t("rail.taskDetail.action.retry")}
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="flex h-[clamp(360px,52vh,560px)] items-center justify-center bg-background p-4">
          <div
            key={selectedResult?.mediaId ?? task.id}
            className="flex h-full w-full items-center justify-center transition-opacity duration-150"
          >
            <PreviewStage task={task} result={selectedResult} />
          </div>
        </div>

        {results.length > 1 ? (
          <div className="flex gap-1.5 overflow-x-auto border-y border-border bg-background/70 px-4 py-3">
            {results.map((result, index) => (
              <button
                key={result.mediaId}
                type="button"
                onClick={() => onSelectMedia(result.mediaId)}
                aria-label={t("rail.preview.counter", {
                  current: index + 1,
                  total: results.length,
                })}
                className={cn(
                  "relative h-14 shrink-0 overflow-hidden rounded-md border transition-transform hover:-translate-y-0.5",
                  result.mediaId === selectedResult?.mediaId
                    ? "border-foreground"
                    : "border-transparent",
                )}
                style={{ aspectRatio: getTaskResultAspectRatio(task, result) }}
              >
                <MediaThumbnail
                  src={result.url}
                  mediaType={result.mediaType}
                  coverSrc={result.coverUrl}
                  imagePreset="thumb"
                  videoPreset="thumb"
                  alt=""
                  className="h-full w-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
                <span className="absolute left-1 top-1 rounded bg-background/80 px-1 text-[9px] font-semibold text-foreground backdrop-blur-sm">
                  {index + 1}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="space-y-5 px-4 py-4">
          {task.status === "failed" && errorMessage ? (
            <section>
              <SectionHeader
                label={t("rail.taskDetail.section.error")}
                actions={
                  <button
                    type="button"
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={() => void copyText(errorMessage, t("rail.taskDetail.copied"))}
                  >
                    {t("rail.taskDetail.action.copyError")}
                  </button>
                }
              />
              <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-destructive/25 bg-destructive/4 p-3 font-mono text-[12px] leading-5 text-destructive">
                {errorMessage}
              </pre>
            </section>
          ) : null}

          <section>
            <SectionHeader
              label={t("rail.taskDetail.section.prompt")}
              actions={
                prompt ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => void copyText(prompt, t("rail.taskDetail.copied"))}
                  >
                    <CopyIcon className="h-3.5 w-3.5" />
                    {t("rail.taskDetail.action.copyPrompt")}
                  </Button>
                ) : null
              }
            />
            <pre className="mt-2 h-40 overflow-y-auto whitespace-pre-wrap wrap-break-word rounded-lg border border-border bg-background/70 p-3 text-[12px] leading-5 text-foreground">
              {prompt || (
                <span className="text-muted-foreground">{t("rail.taskDetail.promptEmpty")}</span>
              )}
            </pre>
          </section>

          <section>
            <SectionHeader label={t("rail.taskDetail.section.params")} />
            <dl className="mt-2 space-y-1.5">
              <DetailRow
                label={t("rail.taskDetail.param.model")}
                value={getGenerationTaskModelDisplay(task)}
              />
              {moodboard ? (
                <>
                  <DetailRow label={t("rail.taskDetail.param.moodboard")} value={moodboard.name} />
                  {moodboard.styleSummary ? (
                    <DetailRow
                      label={t("rail.taskDetail.param.moodboardStyle")}
                      value={moodboard.styleSummary}
                    />
                  ) : null}
                  {moodboard.appliedReferenceImages.length > 0 ? (
                    <DetailRow
                      label={t("rail.taskDetail.param.moodboardRefs")}
                      value={t("rail.taskDetail.param.moodboardRefsCount", {
                        count: moodboard.appliedReferenceImages.length,
                      })}
                    />
                  ) : null}
                  {moodboard.truncated ? (
                    <DetailRow
                      label={t("rail.taskDetail.param.moodboardApplication")}
                      value={t("rail.taskDetail.param.moodboardPartiallyApplied")}
                    />
                  ) : null}
                </>
              ) : null}
              {params.map((row) => (
                <DetailRow
                  key={`${row.labelKey}-${row.value}`}
                  label={t(`rail.taskDetail.param.${row.labelKey}`)}
                  value={row.value}
                />
              ))}
            </dl>
          </section>

          {billingEnabled && (
            <section>
              <SectionHeader label={t("rail.taskDetail.section.credits")} />
              <dl className="mt-2 space-y-1.5">
                <DetailRow
                  label={t("rail.taskDetail.credits.reserved")}
                  value={formatCostUsd(task.reservedMicroUsd)}
                />
                {task.chargedMicroUsd != null ? (
                  <DetailRow
                    label={t("rail.taskDetail.credits.charged")}
                    value={formatCostUsd(task.chargedMicroUsd)}
                  />
                ) : null}
                <DetailRow
                  label={t("rail.taskDetail.credits.status")}
                  value={t(`rail.taskDetail.credits.state.${task.reservationStatus}`)}
                />
              </dl>
            </section>
          )}
        </div>
      </div>
    </aside>
  );
}
