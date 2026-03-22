import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { ArrowClockwiseIcon, XIcon } from "@phosphor-icons/react";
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

function TaskStatusBadge({
  status,
}: {
  status: GenerationTaskSummary["status"];
}) {
  const { t } = useTranslation("canvas");
  const tones: Record<GenerationTaskSummary["status"], string> = {
    queued: "bg-white/[0.06] text-white/72",
    running: "bg-[#0f3d2b] text-[#7ce6a6]",
    succeeded: "bg-[#112a40] text-[#7dc2ff]",
    failed: "bg-[#3b1616] text-[#ff9c9c]",
    cancelled: "bg-white/[0.06] text-white/48",
  };

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tones[status]}`}>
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

  return (
    <div className="rounded-[10px] bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-[12px] font-medium text-white/88">
          {task.type === "video_generate" ? t("rail.taskKinds.video") : t("rail.taskKinds.image")}
        </div>
        <TaskStatusBadge status={task.status} />
      </div>
      <div className="mt-1 line-clamp-2 text-[11px] leading-4 text-white/42">
        {String(task.requestPayload.prompt ?? "")}
      </div>
      {recentSummary ? (
        <div className="mt-1 text-[11px] leading-4 text-white/55">{recentSummary}</div>
      ) : null}
      <div className="mt-2 flex items-center gap-3 text-[10px] text-white/38">
        {task.queuePosition !== null ? (
          <span>{t("rail.taskQueuePosition", { count: task.queuePosition })}</span>
        ) : null}
        <span>{task.providerModel}</span>
      </div>
      {actionKind ? (
        <div className="mt-2">
          <button
            type="button"
            onClick={handleAction}
            disabled={isMutating}
            className="flex h-7 items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 text-[10px] font-medium text-white/72 transition-colors hover:bg-white/[0.1] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {actionKind === "cancel" ? (
              <XIcon className="h-3 w-3" />
            ) : (
              <ArrowClockwiseIcon className="h-3 w-3" />
            )}
            <span>
              {actionKind === "cancel" ? t("rail.taskActions.cancel") : t("rail.taskActions.retry")}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function TaskSection({
  title,
  tasks,
  emptyLabel,
}: {
  title: string;
  tasks: CanvasGenerationTask[];
  emptyLabel: string;
}) {
  return (
    <div className="space-y-2">
      <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/36">
        {title}
      </div>
      {tasks.length === 0 ? (
        <div className="rounded-[10px] bg-white/[0.03] px-3 py-3 text-[11px] leading-4 text-white/42">
          {emptyLabel}
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
}

export function GenerationTaskPanel({ tasks }: { tasks: CanvasGenerationTask[] }) {
  const { t } = useTranslation("canvas");
  const sections = splitGenerationTasksForPanel(tasks);

  return (
    <div className="space-y-3">
      <TaskSection
        title={t("rail.taskSections.active")}
        tasks={sections.active}
        emptyLabel={t("rail.taskSections.activeEmpty")}
      />
      <TaskSection
        title={t("rail.taskSections.recent")}
        tasks={sections.recent}
        emptyLabel={t("rail.taskSections.recentEmpty")}
      />
    </div>
  );
}
