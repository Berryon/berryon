import { WarningCircleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { useGenerationTaskCreatedAt } from "@/hooks/use-flow-history";
import { getNodeFlowErrorKey, type NodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";
import { useInputUploads } from "@/stores/use-input-uploads";
import { ElapsedTime } from "./elapsed-time";

function Wait({ startedAt }: { startedAt: string | null }) {
  return (
    <ElapsedTime
      startedAt={startedAt}
      after={60}
      className="ml-auto shrink-0 pl-2 tabular-nums opacity-70"
    />
  );
}

function TaskWait({ taskId }: { taskId: string }) {
  return <Wait startedAt={useGenerationTaskCreatedAt(taskId)} />;
}

export const isNodeFlowActivityBusy = (activity: NodeFlowActivity | null) =>
  activity === "uploading" || activity === "queued" || activity === "running";

/** Work the canvas knows about outside the node's own run record. */
export type NodeFlowActivity = "uploading" | "queued" | "running" | "failed" | "notStarted";

const STABLE_ROW = {
  width: "calc((100% - 20px) * var(--canvas-zoom, 1))",
  transform: "scale(var(--canvas-inv-zoom, 1))",
  transformOrigin: "bottom left",
};

function statusReason(lifecycle: NodeFlowRunLifecycle, t: (key: string) => string) {
  if (lifecycle.kind === "partial") return `${lifecycle.resultCount}/${lifecycle.requestedCount}`;
  if (lifecycle.kind !== "failed") return undefined;
  if (lifecycle.errorCode) return t(getNodeFlowErrorKey(lifecycle.errorCode));
  return undefined;
}

/**
 * What the latest run is doing, drawn like the design canvas. An empty frame becomes its
 * placeholder. A frame that still shows an earlier take keeps it, dimmed, under one status row.
 */
export function NodeFlowRunStatus({
  lifecycle,
  activity = null,
  mediaType,
  empty,
  startedAt = null,
}: {
  lifecycle: NodeFlowRunLifecycle;
  activity?: NodeFlowActivity | null;
  mediaType: "image" | "video";
  empty: boolean;
  startedAt?: string | null;
}) {
  const { t } = useTranslation("nodeFlow");
  const taskId = lifecycle.active ? lifecycle.run?.taskId : null;
  const uploadPercent = useInputUploads((state) => (taskId ? state.percents[taskId] : undefined));
  const busy = isNodeFlowActivityBusy(activity) || lifecycle.active;
  if (!busy && !activity && !lifecycle.labelKey) return null;
  if (activity === "notStarted" && !empty) return null;
  const elapsed = taskId ? <TaskWait taskId={taskId} /> : <Wait startedAt={startedAt} />;
  let label = t(lifecycle.labelKey ?? "status.running");
  if (activity === "uploading") label = t("assets.uploading");
  else if (activity && !lifecycle.active) label = t(`status.${activity}`);
  if (uploadPercent !== undefined && lifecycle.kind !== "cancelling")
    label = t("status.uploadingInputs", { percent: uploadPercent });
  const reason = statusReason(lifecycle, t);
  const attributes = {
    "aria-live": "polite",
    "data-run-status": activity ?? lifecycle.kind,
    "data-run-result-count": lifecycle.resultCount,
    "data-run-requested-count": lifecycle.requestedCount,
    "data-run-partial": lifecycle.partial ? "true" : undefined,
  } as const;
  if (busy && empty) {
    const waiting = activity === "queued" || lifecycle.kind === "queued";
    let status: "generating" | "queued" | "loading" = waiting ? "queued" : "generating";
    if (activity === "uploading") status = "loading";
    return (
      <div className="absolute inset-0" {...attributes}>
        <MediaPlaceholder
          mediaType={mediaType}
          status={status}
          label={label}
          detail={elapsed}
          frameWidth="100%"
          frameHeight="100%"
          zoomStable
        />
      </div>
    );
  }
  if (busy)
    return (
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl bg-background/60 backdrop-blur-xs"
        {...attributes}
      >
        <div className="berry-media-veil" />
        <div
          className="absolute bottom-2.5 left-2.5 flex items-center gap-[7px] text-[11px] text-foreground"
          style={STABLE_ROW}
        >
          <BerryOrbit />
          <span className="min-w-0 truncate font-medium">{label}</span>
          {elapsed}
        </div>
      </div>
    );
  if (activity === "notStarted")
    return (
      <div
        className="absolute bottom-2.5 left-2.5 text-[11px] text-muted-foreground"
        style={STABLE_ROW}
        {...attributes}
      >
        {label}
      </div>
    );
  const failed = activity === "failed" || lifecycle.kind === "failed";
  if (empty)
    return (
      <div
        className="berry-media absolute inset-0 flex items-center justify-center overflow-hidden rounded-xl"
        {...attributes}
      >
        <div
          className="flex shrink-0 flex-col items-center gap-1.5 px-3 text-center"
          style={{
            width: "calc(100% * var(--canvas-zoom, 1))",
            transform: "scale(var(--canvas-inv-zoom, 1))",
          }}
        >
          <WarningCircleIcon
            size={18}
            className={failed ? "text-destructive" : "text-muted-foreground"}
            aria-hidden
          />
          <p className="font-medium text-xs">{label}</p>
          {reason && (
            <p className="line-clamp-5 text-[11px] text-muted-foreground leading-4">{reason}</p>
          )}
        </div>
      </div>
    );
  return (
    <div
      className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 flex justify-start"
      style={STABLE_ROW}
      {...attributes}
    >
      <span
        className="flex min-w-0 items-center gap-1.5 rounded-full border border-border/80 bg-popover/85 px-2 py-1 text-[11px] text-foreground leading-4 backdrop-blur-md"
        title={reason}
      >
        <WarningCircleIcon
          size={13}
          className={failed ? "shrink-0 text-destructive" : "shrink-0 text-muted-foreground"}
          aria-hidden
        />
        <span className="truncate">
          {label}
          {lifecycle.partial && ` ${reason}`}
        </span>
      </span>
    </div>
  );
}
