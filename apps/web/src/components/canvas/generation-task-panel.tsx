import { OptimizedCdnImage, VideoPosterImage } from "@/components/common/optimized-cdn-image";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  ArrowClockwiseIcon,
  ImageIcon,
  LightningIcon,
  SpinnerGapIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { GenerationTaskSummary } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  getGenerationTaskActionKind,
  getGenerationTaskModelDisplay,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  getRecentTaskSummary,
} from "./generation-task-panel-utils";
import { CanvasTaskListModal } from "./task-center/canvas-task-list-modal";

function TaskThumbnail({ task }: { task: CanvasGenerationTask }) {
  const isActive = task.status === "queued" || task.status === "running";
  const isFailed = task.status === "failed";
  const isVideo = task.type === "video_generate";

  const thumbnailUrl = task.results?.[0]?.url;
  const extraResultCount = Math.max(0, (task.results?.length ?? 0) - 1);

  if (thumbnailUrl && !isActive && !isFailed) {
    return (
      <div className="relative h-full w-full">
        {isVideo ? (
          <VideoPosterImage
            src={thumbnailUrl}
            preset="thumb"
            alt=""
            className="h-full w-full rounded-lg object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <OptimizedCdnImage
            src={thumbnailUrl}
            preset="thumb"
            alt=""
            className="h-full w-full rounded-lg object-cover"
            loading="lazy"
            decoding="async"
          />
        )}
        {extraResultCount > 0 ? (
          <span className="pointer-events-none absolute right-[3px] bottom-[3px] rounded bg-background/80 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-sm">
            +{extraResultCount}
          </span>
        ) : null}
      </div>
    );
  }

  if (isActive) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
        <SpinnerGapIcon className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-destructive/[0.08]">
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

function TaskStatusIndicator({
  status,
}: {
  status: GenerationTaskSummary["status"];
}) {
  const { t } = useTranslation("canvas");
  const config: Record<GenerationTaskSummary["status"], { dot: string; text: string }> = {
    queued: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    running: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    succeeded: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    failed: { dot: "bg-destructive", text: "text-destructive" },
    cancelled: { dot: "bg-muted-foreground/60", text: "text-muted-foreground/60" },
  };

  const { dot, text } = config[status];

  return (
    <span className={`flex items-center gap-1 text-[10px] font-medium ${text}`}>
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
      {t(`rail.taskStatuses.${status}`, {
        defaultValue: getGenerationTaskStatusLabel(status),
      })}
    </span>
  );
}

function TaskRow({
  task,
  onPreview,
  onDetail,
}: {
  task: CanvasGenerationTask;
  onPreview: () => void;
  onDetail: () => void;
}) {
  const { t } = useTranslation("canvas");
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const [isMutating, setIsMutating] = useState(false);
  const actionKind = getGenerationTaskActionKind(task.status);
  const recentSummary = getRecentTaskSummary(task, {
    imageReady: t("rail.taskResults.imageReady"),
    videoReady: t("rail.taskResults.videoReady"),
    cancelled: t("rail.taskResults.cancelled"),
    contentPolicy: t("errors.generation.contentPolicy"),
  });

  const canPreview = task.status === "succeeded" && (task.results?.length ?? 0) > 0;
  const openTask = canPreview ? onPreview : onDetail;

  const handleAction = async () => {
    if (!actionKind || isMutating) {
      return;
    }

    setIsMutating(true);

    try {
      await cancelTasks([task.id]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.requestFailed"));
    } finally {
      setIsMutating(false);
    }
  };

  const title = getGenerationTaskTitle(task, {
    upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
    bgRemove: t("rail.taskDetail.labels.bgRemove"),
    untitled: t("rail.taskDetail.labels.untitled"),
  });

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={openTask}
        aria-label={title}
        className="flex w-full cursor-pointer gap-2.5 rounded-[10px] bg-muted/35 p-2 text-left transition-colors hover:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <TaskStatusIndicator status={task.status} />
            {task.creditsReservationStatus === "consumed" && task.creditsReserved > 0 ? (
              <span
                className="ml-auto flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground"
                title={t("rail.taskCredits", { count: task.creditsReserved })}
              >
                <LightningIcon className="h-3 w-3 text-yellow-500" weight="fill" />
                {task.creditsReserved}
              </span>
            ) : null}
          </div>

          {recentSummary && task.status === "failed" ? (
            <p className="line-clamp-1 text-[10px] leading-3 text-destructive/80 group-hover:text-destructive">
              {recentSummary}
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

  const openTaskModal = (task: CanvasGenerationTask, mediaId: string | null) => {
    setInitialTaskId(task.id);
    setInitialMediaId(mediaId);
    setIsTaskModalOpen(true);
  };

  return (
    <>
      <div className="max-h-[calc(100vh-200px)] space-y-1.5 overflow-y-auto">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            onPreview={() => openTaskModal(task, task.results?.[0]?.mediaId ?? null)}
            onDetail={() => openTaskModal(task, null)}
          />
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
