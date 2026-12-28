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
import { Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { PanelHeader } from "@/components/canvas/rail-panel-chrome";

import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import {
  getNodeFlowErrorKey,
  getNodeFlowRunLifecycle,
  getNodeFlowRunRequestedCount,
  type NodeFlowRunLifecycle,
} from "@/lib/node-flow-run-lifecycle";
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
  const pending = tasks.some(({ lifecycle }) => lifecycle.active);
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
          {pending ? (
            <QueueIcon />
          ) : tasks.length ? (
            <WarningCircleIcon className="text-destructive" />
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
        className="nodrag nopan nowheel w-[min(360px,calc(100vw-20px))] rounded-2xl border-border/80 bg-popover/95 p-3 shadow-lg backdrop-blur-md motion-reduce:animate-none!"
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
            const problem = !lifecycle.active || lifecycle.kind === "unknown";
            const result = lifecycle.run?.results[0];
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
                  <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/50">
                    {result ? (
                      <MediaThumbnail
                        imagePreset="thumb"
                        src={result.url}
                        mediaType={result.mediaType}
                        className="size-full object-cover"
                      />
                    ) : problem ? (
                      <WarningCircleIcon className="size-4 text-destructive" />
                    ) : (
                      <Icon className="size-4 text-muted-foreground" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 wrap-anywhere text-[13px] font-medium">
                      {title}
                    </span>
                    <Shimmer
                      active={!problem}
                      className={
                        problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                      }
                    >
                      {lifecycle.labelKey ? t(lifecycle.labelKey) : ""}
                    </Shimmer>
                    {lifecycle.kind === "failed" && lifecycle.errorCode && (
                      <span className="mt-1 block text-xs leading-4 text-muted-foreground">
                        {t(getNodeFlowErrorKey(lifecycle.errorCode))}
                      </span>
                    )}
                  </span>
                </button>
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
