import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import type { GenerationTaskSummary } from "@repo/shared";
import { useTranslation } from "react-i18next";

const ACTIVE_STATUSES = new Set<GenerationTaskSummary["status"]>(["queued", "running"]);

interface TaskPanelSections<
  TTask extends { status: GenerationTaskSummary["status"]; updatedAt: string },
> {
  active: TTask[];
  recent: TTask[];
}

export function splitGenerationTasksForPanel<
  TTask extends { status: GenerationTaskSummary["status"]; updatedAt: string },
>(tasks: TTask[], options?: { recentLimit?: number }): TaskPanelSections<TTask> {
  const recentLimit = options?.recentLimit ?? 6;
  const sortedTasks = [...tasks].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );

  return {
    active: sortedTasks.filter((task) => ACTIVE_STATUSES.has(task.status)),
    recent: sortedTasks.filter((task) => !ACTIVE_STATUSES.has(task.status)).slice(0, recentLimit),
  };
}

function TaskStatusBadge({
  status,
}: {
  status: GenerationTaskSummary["status"];
}) {
  const tones: Record<GenerationTaskSummary["status"], string> = {
    queued: "bg-white/[0.06] text-white/72",
    running: "bg-[#0f3d2b] text-[#7ce6a6]",
    succeeded: "bg-[#112a40] text-[#7dc2ff]",
    failed: "bg-[#3b1616] text-[#ff9c9c]",
    cancelled: "bg-white/[0.06] text-white/48",
  };

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tones[status]}`}>
      {status}
    </span>
  );
}

function TaskRow({ task }: { task: CanvasGenerationTask }) {
  const { t } = useTranslation("canvas");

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
      <div className="mt-2 flex items-center gap-3 text-[10px] text-white/38">
        {task.queuePosition !== null ? (
          <span>{t("rail.taskQueuePosition", { count: task.queuePosition })}</span>
        ) : null}
        <span>{task.providerModel}</span>
      </div>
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
