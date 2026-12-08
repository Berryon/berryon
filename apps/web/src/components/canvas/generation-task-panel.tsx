import {
  ArrowClockwiseIcon,
  ImageIcon,
  LightningIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { GenerationTaskSummary } from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  getGenerationTaskActionKind,
  getGenerationTaskModelDisplay,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  getRecentTaskSummary,
  isGenerationTaskSubmissionUnknown,
} from "./generation-task-panel-utils";
import { CanvasTaskListModal } from "./task-center/canvas-task-list-modal";

function TaskThumbnail({ task }: { task: CanvasGenerationTask }) {
  const isActive = task.status === "queued" || task.status === "running";
  const isSubmissionUnknown = isGenerationTaskSubmissionUnknown(task);
  const isFailed = task.status === "failed";
  const isVideo = task.type === "video_generate";

  const thumbnailUrl = task.results?.[0]?.url;
  const extraResultCount = Math.max(0, (task.results?.length ?? 0) - 1);

  if (thumbnailUrl && !isActive && !isFailed) {
    return (
      <div className="relative h-full w-full">
        <MediaThumbnail
          src={thumbnailUrl}
          mediaType={isVideo ? "video" : "image"}
          coverSrc={task.results?.[0]?.coverUrl}
          imagePreset="thumb"
          videoPreset="thumb"
          alt=""
          className="h-full w-full rounded-lg object-cover"
          loading="lazy"
          decoding="async"
        />
        {extraResultCount > 0 ? (
          <span className="pointer-events-none absolute right-[3px] bottom-[3px] rounded bg-background/80 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-xs">
            +{extraResultCount}
          </span>
        ) : null}
      </div>
    );
  }

  if (isActive) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
        {isSubmissionUnknown ? (
          <WarningCircleIcon className="h-5 w-5 text-destructive" />
        ) : (
          <BerryOrbit className="size-5 text-muted-foreground" />
        )}
      </div>
    );
  }

  if (isFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-destructive/8">
        <WarningCircleIcon className="h-5 w-5 text-destructive" />
      </div>
    );
  }

  const Icon = isVideo ? VideoCameraIcon : ImageIcon;
  return (
    <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
      <Icon className="h-5 w-5 text-muted-foreground" />
    </div>
  );
}

function TaskStatusIndicator({ task }: { task: CanvasGenerationTask }) {
  const { t } = useTranslation("canvas");
  const config: Record<GenerationTaskSummary["status"], { dot: string; text: string }> = {
    awaiting_submission: { dot: "bg-muted-foreground/60", text: "text-muted-foreground" },
    queued: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    running: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    succeeded: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    failed: { dot: "bg-destructive", text: "text-destructive" },
    cancelled: { dot: "bg-muted-foreground/60", text: "text-muted-foreground/60" },
  };

  const { dot, text } = config[task.status];

  return (
    <span className={`flex items-center gap-1 text-[10px] font-medium ${text}`}>
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
      {t(getGenerationTaskStatusKey(task), {
        defaultValue: getGenerationTaskStatusLabel(task.status),
      })}
    </span>
  );
}

function TaskRow({ task, onDetail }: { task: CanvasGenerationTask; onDetail: () => void }) {
  const { t } = useTranslation("canvas");
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const [isMutating, setIsMutating] = useState(false);
  const actionKind = getGenerationTaskActionKind(task.status);
  const recentSummary = getRecentTaskSummary(task, {
    imageReady: t("rail.taskResults.imageReady"),
    videoReady: t("rail.taskResults.videoReady"),
    cancelled: t("rail.taskResults.cancelled"),
    contentPolicy: t("errors.generation.contentPolicy"),
    outputPolicy: t("errors.generation.outputPolicy"),
    deliveryTimeout: t("rail.deliveryTimeout"),
    failed: t("errors.generation.failed"),
  });

  const handleAction = async () => {
    if (!actionKind || isMutating) {
      return;
    }

    setIsMutating(true);

    try {
      const cancelled = await cancelTasks([task.id]);
      if (!cancelled.some((item) => item.id === task.id)) {
        toast.warning(t("rail.taskCenter.cancelUnavailable"));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.requestFailed"));
    } finally {
      setIsMutating(false);
    }
  };

  const title = getGenerationTaskTitle(task, {
    upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
    bgRemove: t("rail.taskDetail.labels.bgRemove"),
    expand: t("rail.taskDetail.labels.expand"),
    untitled: t("rail.taskDetail.labels.untitled"),
  });

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onDetail}
        aria-label={title}
        className="flex w-full cursor-pointer gap-2.5 rounded-[10px] bg-muted/35 p-2 text-left transition-colors hover:bg-muted/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg transition-opacity group-hover:opacity-90">
          <TaskThumbnail task={task} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-0.5 py-0.5">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1 pr-5">
              <p className="line-clamp-2 text-[11px] leading-4 text-foreground hover:text-foreground">
                {title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="truncate">{getGenerationTaskModelDisplay(task)}</span>
            <TaskStatusIndicator task={task} />
            {task.reservationStatus === "consumed" && task.reservedMicroUsd > 0 ? (
              <span
                className="ml-auto flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground"
                title={t("rail.taskCharge", {
                  cost: formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd),
                })}
              >
                <LightningIcon className="h-3 w-3 text-yellow-500" weight="fill" />
                {formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd)}
              </span>
            ) : null}
          </div>

          {recentSummary && task.status === "failed" ? (
            <p className="line-clamp-1 text-[10px] leading-3 text-destructive/80 group-hover:text-destructive">
              {recentSummary}
            </p>
          ) : null}
          {isGenerationTaskSubmissionUnknown(task) ? (
            <p className="line-clamp-2 text-[10px] leading-3 text-destructive/80">
              {t("rail.submissionUnknown")}
            </p>
          ) : null}
        </div>
      </button>
      {actionKind ? (
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={isMutating}
          aria-label={
            actionKind === "cancel" ? t("rail.taskActions.cancel") : t("rail.taskActions.retry")
          }
          className="absolute right-2 top-2 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionKind === "cancel" ? (
            <XIcon className="h-3.5 w-3.5" />
          ) : (
            <ArrowClockwiseIcon className="h-3.5 w-3.5" />
          )}
        </button>
      ) : null}
    </div>
  );
}

export function GenerationTaskPanel({ tasks }: { tasks: CanvasGenerationTask[] }) {
  const projectId = tasks[0]?.projectId ?? null;
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [initialTaskId, setInitialTaskId] = useState<string | null>(null);
  const [initialMediaId, setInitialMediaId] = useState<string | null>(null);

  const openTaskModal = (task: CanvasGenerationTask) => {
    setInitialTaskId(task.id);
    setInitialMediaId(null);
    setIsTaskModalOpen(true);
  };

  return (
    <>
      <div className="max-h-[calc(100vh-200px)] space-y-1.5 overflow-y-auto">
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} onDetail={() => openTaskModal(task)} />
        ))}
      </div>
      {projectId ? (
        <CanvasTaskListModal
          projectId={projectId}
          open={isTaskModalOpen}
          onOpenChange={setIsTaskModalOpen}
          purpose="browse"
          initialTaskId={initialTaskId}
          initialMediaId={initialMediaId}
        />
      ) : null}
    </>
  );
}
