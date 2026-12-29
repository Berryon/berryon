import {
  ClockIcon,
  ImageIcon,
  LightningIcon,
  VideoCameraIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { formatCostUsd } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { useBillingEnabled } from "@/lib/billing-display";
import { cn } from "@/lib/utils";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  getGenerationTaskModelDisplay,
  getGenerationTaskRawPrompt,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  isGenerationTaskSubmissionUnknown,
} from "../generation-task-panel-utils";
import { TaskParamChips, TaskPromptSummary } from "./task-card-details";
import type { TaskSelectionConfig } from "./task-center-types";
import { getTaskActivityTimestamp, getTaskResults, relativeTime } from "./task-center-utils";
import { TaskMediaStrip } from "./task-media-strip";

const STATUS_STYLES = {
  awaiting_submission: "text-muted-foreground",
  queued: "text-muted-foreground",
  running: "text-muted-foreground",
  succeeded: "text-muted-foreground",
  failed: "text-destructive",
  cancelled: "text-muted-foreground",
} satisfies Record<CanvasGenerationTask["status"], string>;

function StatusIcon({ task }: { task: CanvasGenerationTask }) {
  if (isGenerationTaskSubmissionUnknown(task)) {
    return <WarningCircleIcon className="h-4 w-4 text-destructive" />;
  }
  if (task.status === "failed") {
    return <WarningCircleIcon className="h-4 w-4 text-destructive" />;
  }
  if (task.status === "queued" || task.status === "running") {
    return <BerryOrbit className="size-4 text-muted-foreground" />;
  }
  return task.type === "video_generate" ? (
    <VideoCameraIcon className="h-4 w-4 text-muted-foreground" />
  ) : (
    <ImageIcon className="h-4 w-4 text-muted-foreground" />
  );
}

function TaskMetaLine({ task }: { task: CanvasGenerationTask }) {
  const { t, i18n } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const results = getTaskResults(task);

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
      <span
        className={cn(
          "font-medium",
          isGenerationTaskSubmissionUnknown(task) ? "text-destructive" : STATUS_STYLES[task.status],
        )}
      >
        {t(getGenerationTaskStatusKey(task), {
          defaultValue: getGenerationTaskStatusLabel(task.status),
        })}
      </span>
      <span>{getGenerationTaskModelDisplay(task)}</span>
      <span className="inline-flex items-center gap-1">
        <ClockIcon className="h-3 w-3" />
        {relativeTime(getTaskActivityTimestamp(task), i18n.resolvedLanguage ?? "en")}
      </span>
      {results.length > 0 ? (
        <span>{t("rail.taskCenter.resultCount", { count: results.length })}</span>
      ) : null}
      {billingEnabled && task.reservedMicroUsd > 0 ? (
        <span className="inline-flex items-center gap-0.5">
          {task.reservationStatus === "refunded" ? (
            t("rail.taskDetail.credits.state.refunded")
          ) : (
            <>
              <LightningIcon className="h-3 w-3 text-yellow-500" weight="fill" />
              {formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd)}
            </>
          )}
        </span>
      ) : null}
    </div>
  );
}

export function TaskGroupList({
  tasks,
  selectedTaskId,
  selectedMediaId,
  selection,
  onSelectTask,
  onSelectMedia,
}: {
  tasks: CanvasGenerationTask[];
  selectedTaskId: string | null;
  selectedMediaId: string | null;
  selection?: TaskSelectionConfig;
  onSelectTask: (taskId: string) => void;
  onSelectMedia: (taskId: string, mediaId: string) => void;
}) {
  const { t } = useTranslation("canvas");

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
    <div className="space-y-3">
      {tasks.map((task) => {
        const title = getGenerationTaskTitle(task, {
          upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
          angle: t("rail.taskDetail.labels.angle"),
          bgRemove: t("rail.taskDetail.labels.bgRemove"),
          vectorize: t("rail.taskDetail.labels.vectorize"),
          expand: t("rail.taskDetail.labels.expand"),
          untitled: t("rail.taskDetail.labels.untitled"),
        });
        const prompt = getGenerationTaskRawPrompt(task) ?? "";
        const results = getTaskResults(task);
        const selectedInTask =
          selection?.selectedAssets.filter((asset) => asset.taskId === task.id).length ?? 0;

        return (
          <section
            key={task.id}
            aria-current={selectedTaskId === task.id ? "true" : undefined}
            className={cn(
              "group relative rounded-lg border bg-card/75 p-3 transition-colors hover:bg-card",
              selectedTaskId === task.id
                ? "border-foreground/70 bg-card ring-1 ring-foreground/20"
                : "border-border/80",
            )}
          >
            <button
              type="button"
              onClick={() => onSelectTask(task.id)}
              aria-label={title}
              className="absolute inset-0 z-0 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div className="pointer-events-none relative z-10 flex gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted/50 transition-colors">
                <StatusIcon task={task} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <TaskPromptSummary title={title} prompt={prompt} />
                  </div>
                  {selectedInTask > 0 ? (
                    <span className="shrink-0 rounded-full border border-primary/60 bg-primary text-primary-foreground px-2 py-0.5 text-[10px] font-medium">
                      {t("rail.taskCenter.selectedInTask", { count: selectedInTask })}
                    </span>
                  ) : null}
                </div>
                <TaskMetaLine task={task} />
                {isGenerationTaskSubmissionUnknown(task) ? (
                  <p className="mt-2 text-[11px] leading-4 text-destructive">
                    {t("rail.submissionUnknown")}
                  </p>
                ) : null}
                <TaskParamChips task={task} className="mt-2" />
                <div className="pointer-events-auto mt-3">
                  <TaskMediaStrip
                    task={task}
                    taskId={task.id}
                    results={results}
                    selectedMediaId={selectedTaskId === task.id ? selectedMediaId : null}
                    selection={selection}
                    onSelectMedia={onSelectMedia}
                  />
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
