import {
  ClockCounterClockwiseIcon,
  ImageIcon,
  QueueIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  WaveformIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PanelHeader } from "@/components/canvas/rail-panel-chrome";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import { useGenerationTaskCreatedAt } from "@/hooks/use-flow-history";
import { billingEnabled, useCostLabel } from "@/lib/billing-display";
import { getNodeFlowInputs, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { previewNodeFlowRequest } from "@/lib/node-flow-quote";
import {
  getNodeFlowErrorKey,
  getNodeFlowRunLifecycle,
  getNodeFlowRunRequestedCount,
  type NodeFlowRunLifecycle,
} from "@/lib/node-flow-run-lifecycle";
import { formatNodeFlowVideoTime } from "@/lib/node-flow-video-controls";
import { useOptionalNodeFlowUI } from "./context";
import { LibraryThumbnail } from "./library-media";
import { nodeFlowWheelGuard } from "./wheel-guard";

export interface NodeFlowActiveTask {
  node: NodeFlowNode;
  lifecycle: NodeFlowRunLifecycle;
}

/** Nodes whose latest generation is still in flight, in canvas order. */
export function getNodeFlowActiveTasks(
  document: NodeFlowDocument,
  includeProblems = false,
): NodeFlowActiveTask[] {
  // Avoid scanning the full result history for every idle node on each canvas edit.
  const active = new Set<string>();
  for (const run of document.runs) {
    if (
      run.status === "queued" ||
      run.status === "running" ||
      (includeProblems &&
        run.status !== "cancelled" &&
        (run.status !== "succeeded" || run.results.length < getNodeFlowRunRequestedCount(run)))
    )
      active.add(run.nodeId);
    else active.delete(run.nodeId);
  }
  return document.nodes.flatMap((node) => {
    if (!active.has(node.id)) return [];
    const lifecycle = getNodeFlowRunLifecycle(document, node.id);
    return lifecycle.active || lifecycle.kind === "failed" || lifecycle.partial
      ? [{ node, lifecycle }]
      : [];
  });
}

export interface NodeFlowTasksPopoverProps {
  document: NodeFlowDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portalContainer: HTMLElement | null;
  disabled?: boolean;
  onLocate: (nodeId: string) => void;
  onCancel: (nodeId: string) => void;

  onBatchHost?: (element: HTMLElement | null) => void;
  batchOpen?: boolean;
  onBatchOpenChange?: (open: boolean) => void;
}

function ElapsedTime({ taskId }: { taskId: string }) {
  const created = useGenerationTaskCreatedAt(taskId);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!created) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [created]);
  const elapsed = created ? (now - Date.parse(created)) / 1000 : NaN;
  if (!Number.isFinite(elapsed) || elapsed < 0) return null;
  return (
    <span className="ml-2 text-[11px] tabular-nums text-muted-foreground">
      {formatNodeFlowVideoTime(elapsed)}
    </span>
  );
}

export function taskThumbnail(doc: NodeFlowDocument, { node, lifecycle }: NodeFlowActiveTask) {
  const result = lifecycle.run?.results[0];
  if (result)
    return {
      src: result.url,
      mediaType: result.mediaType,
      cover: "coverUrl" in result ? result.coverUrl : undefined,
    };
  const inputs = lifecycle.run?.inputs.length
    ? lifecycle.run.inputs
    : getNodeFlowInputs(doc, node.id);
  const input =
    inputs.find((item) => !item.mediaType || item.mediaType === "image") ??
    inputs.find((item) => item.mediaType === "video");
  if (input) return { src: input.media.url, mediaType: input.mediaType ?? "image" };
  if (node.media && (node.type === "image" || node.type === "video"))
    return { src: node.media.url, mediaType: node.type };
  return null;
}

function RetryTask({ node, lifecycle, disabled }: { disabled?: boolean } & NodeFlowActiveTask) {
  const ui = useOptionalNodeFlowUI();
  const { t } = useTranslation("nodeFlow");
  const price = useCostLabel("approval");
  const run = lifecycle.run;
  if (
    !ui ||
    !run ||
    !lifecycle.canRetry ||
    lifecycle.kind !== "failed" ||
    isNodeFlowNodeLocked(ui.document, node.id)
  )
    return null;
  const edit =
    run.request.kind === "image-edit" || run.request.kind === "video-edit" ? run.request : null;
  if (edit && !ui.onRetryImageEdit) return null;
  let amount: number;
  try {
    amount = edit ? edit.approvedMicroUsd : previewNodeFlowRequest(ui.document, node).microUsd;
  } catch {
    return null;
  }
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className="h-auto min-h-8 shrink-0 flex-col gap-0 px-2 py-1 text-xs"
      disabled={disabled || ui.disabled || (ui.isNodeSubmitting?.(node.id) ?? ui.busy)}
      onClick={() => {
        if (edit) ui.onRetryImageEdit?.(node.id, run.id);
        else ui.onRun(node.id, billingEnabled ? amount : undefined);
      }}
    >
      {t("retry")}
      {billingEnabled && <span className="text-[11px] tabular-nums">{price(amount)}</span>}
    </Button>
  );
}

export function NodeFlowTasksPopover({
  document,
  open,
  onOpenChange,
  portalContainer,
  disabled,
  onLocate,
  onCancel,
}: NodeFlowTasksPopoverProps) {
  const { t } = useTranslation("nodeFlow");
  const tasks = useMemo(() => getNodeFlowActiveTasks(document, true), [document]);
  const label = t("tasks.title");
  const failed = tasks.some(
    ({ lifecycle }) => lifecycle.kind === "failed" || lifecycle.kind === "unknown",
  );
  if (!tasks.length && !open) return null;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={label}
          title={label}
          data-tasks-trigger="true"
          className="rounded-full border border-border/80 bg-popover/75 backdrop-blur-md"
        >
          {failed ? (
            <WarningCircleIcon className="text-destructive" />
          ) : tasks.length ? (
            <QueueIcon />
          ) : (
            <ClockCounterClockwiseIcon />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        container={portalContainer}
        collisionBoundary={portalContainer?.closest(".node-flow-canvas")}
        collisionPadding={10}
        align="end"
        sideOffset={8}
        aria-label={label}
        data-tasks-popover="true"
        style={{ zIndex: 260 }}
        className="pointer-events-auto nodrag nopan nowheel w-[min(360px,calc(100vw-20px))] rounded-2xl border-border/80 bg-popover/95 p-3 shadow-lg backdrop-blur-md motion-reduce:animate-none!"
      >
        <Suspense fallback={label}>
          <PanelHeader title={label} onClose={() => onOpenChange(false)} />
        </Suspense>
        {!tasks.length && (
          <p role="status" className="py-6 text-center text-xs text-muted-foreground">
            {t("tasks.empty")}
          </p>
        )}
        <ul className="max-h-[min(60dvh,calc(var(--radix-popover-content-available-height)-72px))] space-y-2 overflow-y-auto overscroll-contain">
          {tasks.map(({ node, lifecycle }) => {
            const title = node.title.trim() || t(`media.${node.type}`);
            const Icon =
              node.type === "image"
                ? ImageIcon
                : node.type === "video"
                  ? VideoCameraIcon
                  : WaveformIcon;
            const problem = lifecycle.kind === "failed" || lifecycle.kind === "unknown";
            const thumbnail = taskThumbnail(document, { node, lifecycle });
            const reason = getNodeFlowErrorKey(lifecycle.errorCode);
            const status = lifecycle.partial
              ? t("tasks.ready", { count: lifecycle.resultCount, total: lifecycle.requestedCount })
              : lifecycle.kind === "failed"
                ? t("tasks.failed")
                : lifecycle.labelKey
                  ? t(lifecycle.labelKey)
                  : "";
            return (
              <li
                key={node.id}
                data-task-node={node.id}
                className="flex items-center gap-2 rounded-lg border border-border/80 bg-card/75 pr-2 hover:bg-card"
              >
                <button
                  type="button"
                  title={t("tasks.locate")}
                  onClick={() => {
                    onLocate(node.id);
                    onOpenChange(false);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-3 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-muted/50">
                    {thumbnail ? (
                      <LibraryThumbnail small {...thumbnail} />
                    ) : (
                      <Icon className="size-4 text-muted-foreground" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 wrap-anywhere text-[13px] font-medium">
                      {title}
                    </span>
                    <Shimmer
                      active={lifecycle.active && !problem}
                      className={
                        problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                      }
                    >
                      {status}
                    </Shimmer>
                    {lifecycle.active && !problem && lifecycle.run?.taskId && (
                      <ElapsedTime taskId={lifecycle.run.taskId} />
                    )}
                    {lifecycle.kind === "failed" && (
                      <span className="mt-1 block text-xs leading-4 text-muted-foreground">
                        {t(
                          lifecycle.labelKey === "status.emptyResult"
                            ? "status.emptyResult"
                            : reason === "errors.failed"
                              ? "tasks.noResult"
                              : reason,
                        )}
                      </span>
                    )}
                  </span>
                </button>
                {lifecycle.kind === "failed" && (
                  <RetryTask node={node} lifecycle={lifecycle} disabled={disabled} />
                )}
                {lifecycle.canCancel && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label={t("tasks.cancel", { title })}
                    title={t("cancel")}
                    data-task-cancel="true"
                    disabled={disabled}
                    onClick={() => onCancel(node.id)}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
