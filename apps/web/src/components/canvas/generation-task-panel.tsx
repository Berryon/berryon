import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  ArrowClockwiseIcon,
  ImageIcon,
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
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
  splitGenerationTasksForPanel,
} from "./generation-task-panel-utils";

type TabKey = "active" | "recent";

function TaskThumbnail({ task }: { task: CanvasGenerationTask }) {
  const isActive = task.status === "queued" || task.status === "running";
  const isFailed = task.status === "failed";
  const isVideo = task.type === "video_generate";

  // Succeeded tasks with a result URL show the thumbnail
  if (task.resultUrl && !isActive && !isFailed) {
    return <img src={task.resultUrl} alt="" className="h-full w-full rounded-lg object-cover" />;
  }

  // Active tasks show a loading animation
  if (isActive) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
        <SpinnerGapIcon className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Failed tasks show a warning icon
  if (isFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-[#3b1616]/40">
        <WarningCircleIcon className="h-5 w-5 text-[#ff9c9c]" />
      </div>
    );
  }

  // Fallback: type icon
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

function TaskRow({ task }: { task: CanvasGenerationTask }) {
  const { t } = useTranslation("canvas");
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const [isMutating, setIsMutating] = useState(false);
  const actionKind = getGenerationTaskActionKind(task.status);
  const recentSummary = getRecentTaskSummary(task, {
    imageReady: t("rail.taskResults.imageReady"),
    videoReady: t("rail.taskResults.videoReady"),
    cancelled: t("rail.taskResults.cancelled"),
  });

  const handleAction = async () => {
    if (!actionKind || isMutating) {
      return;
    }

    setIsMutating(true);

    try {
      if (actionKind === "cancel") {
        await cancelTasks([task.id]);
      } else {
        await retryTasks([task.id]);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.requestFailed"));
    } finally {
      setIsMutating(false);
    }
  };

  const prompt = String(task.requestPayload.prompt ?? "");

  return (
    <div className="flex gap-2.5 rounded-[10px] bg-muted/35 p-2">
      {/* Thumbnail */}
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg">
        <TaskThumbnail task={task} />
      </div>

      {/* Info */}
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
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="truncate">{task.providerModel}</span>
          <TaskStatusIndicator status={task.status} />
        </div>

        {recentSummary && task.status === "failed" ? (
          <p className="line-clamp-1 text-[10px] leading-3 text-[#ff9c9c]/80">{recentSummary}</p>
        ) : null}
      </div>
    </div>
  );
}

function TaskTab({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "relative px-1 pb-1.5 text-[11px] font-medium transition-colors",
        active ? "text-foreground" : "text-muted-foreground hover:text-foreground/70",
      ].join(" ")}
    >
      <span>
        {label}
        {count != null && count > 0 ? (
          <span className="ml-1 text-[10px] text-muted-foreground">{count}</span>
        ) : null}
      </span>
      {active ? (
        <span className="absolute inset-x-0 bottom-0 h-[1.5px] rounded-full bg-foreground" />
      ) : null}
    </button>
  );
}

export function GenerationTaskPanel({ tasks }: { tasks: CanvasGenerationTask[] }) {
  const { t } = useTranslation("canvas");
  const sections = splitGenerationTasksForPanel(tasks);
  const hasActive = sections.active.length > 0;
  const [tab, setTab] = useState<TabKey>(hasActive ? "active" : "recent");

  const currentTasks = tab === "active" ? sections.active : sections.recent;

  return (
    <div>
      {/* Tabs */}
      <div className="flex gap-3 border-b border-border/60 px-1">
        <TaskTab
          label={t("rail.taskSections.active")}
          count={sections.active.length}
          active={tab === "active"}
          onClick={() => setTab("active")}
        />
        <TaskTab
          label={t("rail.taskSections.recent")}
          active={tab === "recent"}
          onClick={() => setTab("recent")}
        />
      </div>

      {/* Task list */}
      <div className="mt-2 space-y-1.5">
        {currentTasks.length === 0 ? (
          <div className="rounded-[10px] bg-muted/35 px-3 py-3 text-[11px] leading-4 text-muted-foreground">
            {tab === "active"
              ? t("rail.taskSections.activeEmpty")
              : t("rail.taskSections.recentEmpty")}
          </div>
        ) : (
          currentTasks.map((task) => <TaskRow key={task.id} task={task} />)
        )}
      </div>
    </div>
  );
}
