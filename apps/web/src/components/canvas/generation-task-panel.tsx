import { CdnImage } from "@/components/common/cdn-image";
import { requestCanvasSave } from "@/lib/canvas-events";
import { readGenerationBinding } from "@/lib/generation-binding";
import { placeTaskResultsAtViewport } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  ArrowClockwiseIcon,
  ImageIcon,
  LightningIcon,
  PushPinIcon,
  SpinnerGapIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { GenerationTaskSummary } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import {
  canApplyTaskToCanvas,
  getGenerationTaskActionKind,
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
} from "./generation-task-panel-utils";

function TaskThumbnail({ task }: { task: CanvasGenerationTask }) {
  const isActive = task.status === "queued" || task.status === "running";
  const isFailed = task.status === "failed";
  const isVideo = task.type === "video_generate";

  const thumbnailUrl = task.results?.[0]?.url;
  const extraResultCount = Math.max(0, (task.results?.length ?? 0) - 1);

  if (thumbnailUrl && !isActive && !isFailed) {
    return (
      <div className="relative h-full w-full">
        <CdnImage src={thumbnailUrl} alt="" className="h-full w-full rounded-lg object-cover" />
        {extraResultCount > 0 ? (
          <span className="pointer-events-none absolute right-[3px] bottom-[3px] rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-sm">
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
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-[#3b1616]/40">
        <WarningCircleIcon className="h-5 w-5 text-[#ff9c9c]" />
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
    running: { dot: "bg-[#7ce6a6]", text: "text-[#7ce6a6]" },
    succeeded: { dot: "bg-[#7dc2ff]", text: "text-[#7dc2ff]" },
    failed: { dot: "bg-[#ff9c9c]", text: "text-[#ff9c9c]" },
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
  existingTaskIds,
}: {
  task: CanvasGenerationTask;
  existingTaskIds: Set<string>;
}) {
  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const [isMutating, setIsMutating] = useState(false);
  const [isPinning, setIsPinning] = useState(false);
  const actionKind = getGenerationTaskActionKind(task.status);
  const recentSummary = getRecentTaskSummary(task, {
    imageReady: t("rail.taskResults.imageReady"),
    videoReady: t("rail.taskResults.videoReady"),
    cancelled: t("rail.taskResults.cancelled"),
  });
  const canPin = !actionKind && canApplyTaskToCanvas(task, existingTaskIds, Date.now());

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

  const handlePin = async () => {
    if (isPinning) return;
    setIsPinning(true);
    try {
      await placeTaskResultsAtViewport(editor, task);
      requestCanvasSave();
      toast.success(t("rail.taskActions.applySuccess"));
    } catch (error) {
      console.error("Failed to place task results on canvas", error);
      toast.error(t("rail.taskActions.applyFailed"));
    } finally {
      setIsPinning(false);
    }
  };

  const prompt = String(task.requestPayload.prompt ?? "");

  return (
    <div className="flex gap-2.5 rounded-[10px] bg-muted/35 p-2">
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg">
        <TaskThumbnail task={task} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div className="flex items-start justify-between gap-1.5">
          <p className="line-clamp-1 text-[11px] leading-4 text-foreground">{prompt}</p>
          {actionKind ? (
            <button
              type="button"
              onClick={handleAction}
              disabled={isMutating}
              aria-label={
                actionKind === "cancel" ? t("rail.taskActions.cancel") : t("rail.taskActions.retry")
              }
              className="shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionKind === "cancel" ? (
                <XIcon className="h-3.5 w-3.5" />
              ) : (
                <ArrowClockwiseIcon className="h-3.5 w-3.5" />
              )}
            </button>
          ) : canPin ? (
            <button
              type="button"
              onClick={handlePin}
              disabled={isPinning}
              aria-label={t("rail.taskActions.applyToCanvas")}
              title={t("rail.taskActions.applyToCanvas")}
              className="shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PushPinIcon className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="truncate">{task.providerModel}</span>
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
          <p className="line-clamp-1 text-[10px] leading-3 text-[#ff9c9c]/80">{recentSummary}</p>
        ) : null}
      </div>
    </div>
  );
}

export function GenerationTaskPanel({ tasks }: { tasks: CanvasGenerationTask[] }) {
  const editor = useEditor();

  // Recompute whenever the tasks list changes — a newly-resolved task means
  // a binding probably just landed on canvas. The computation reads shapes
  // from `editor`, but re-running it only on task changes is sufficient
  // because that's the only moment the set's contents can change.
  const taskStatusSignal = tasks.map((task) => `${task.id}:${task.status}`).join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: taskStatusSignal is the invalidation signal; editor is read inside
  const existingTaskIds = useMemo(() => {
    const ids = new Set<string>();
    for (const shape of editor.getCurrentPageShapes()) {
      if (shape.type !== "image" && shape.type !== "video") continue;
      const binding = readGenerationBinding(shape.meta);
      if (binding) {
        ids.add(binding.taskId);
      }
    }
    return ids;
  }, [editor, taskStatusSignal]);

  return (
    <div className="max-h-[calc(100vh-200px)] space-y-1.5 overflow-y-auto">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} existingTaskIds={existingTaskIds} />
      ))}
    </div>
  );
}
