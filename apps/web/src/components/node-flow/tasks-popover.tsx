import * as Popover from "@radix-ui/react-popover";
import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { useLayoutEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { guardCompositionEscape } from "@/lib/ime-keyboard";
import { getNodeFlowRunLifecycle, type NodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";
import { FlowIcon, type FlowIconName } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./tasks-popover.css";

const NODE_ICONS: Record<NodeFlowNode["type"], FlowIconName> = {
  text: "node-text",
  image: "node-image",
  video: "node-video",
  audio: "node-audio",
  playlist: "playlist",
};

export interface NodeFlowActiveTask {
  node: NodeFlowNode;
  lifecycle: NodeFlowRunLifecycle;
}

/** Nodes whose latest generation is still in flight, in canvas order. */
export function getNodeFlowActiveTasks(document: NodeFlowDocument): NodeFlowActiveTask[] {
  // Avoid scanning the full result history for every idle node on each canvas edit.
  const active = new Set<string>();
  for (const run of document.runs) {
    if (run.status === "queued" || run.status === "running") active.add(run.nodeId);
    else active.delete(run.nodeId);
  }
  return document.nodes.flatMap((node) => {
    if (!active.has(node.id)) return [];
    const lifecycle = getNodeFlowRunLifecycle(document, node.id);
    return lifecycle.active ? [{ node, lifecycle }] : [];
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
}

/**
 * Top-right "Tasks": a count of running and queued generations in this canvas, and a popover that
 * lists them with their status and a cancel button.
 */
export function NodeFlowTasksPopover({
  document,
  open,
  onOpenChange,
  portalContainer,
  disabled = false,
  onLocate,
  onCancel,
}: NodeFlowTasksPopoverProps) {
  const { t } = useTranslation("nodeFlow");
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => nodeFlowWheelGuard(content), [content]);
  const tasks = useMemo(() => getNodeFlowActiveTasks(document), [document]);
  const queued = tasks.filter(({ lifecycle }) => lifecycle.kind === "queued").length;
  const running = tasks.length - queued;
  const label = t("tasks.title");
  if (tasks.length === 0 && !open) return null;
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        className="flex size-10 items-center justify-center rounded-full border border-border/80 bg-popover/75 text-foreground backdrop-blur-md hover:bg-accent [&_svg]:size-4"
        data-tasks-trigger="true"
        aria-label={tasks.length > 0 ? t("tasks.triggerLabel", { count: tasks.length }) : label}
        disabled={disabled}
      >
        <FlowIcon name="tasks" />
      </Popover.Trigger>
      {portalContainer && (
        <Popover.Portal container={portalContainer}>
          <Popover.Content
            ref={setContent}
            className="nf-menu nf-tasks nodrag nopan nowheel"
            data-tasks-popover="true"
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={16}
            style={{ zIndex: 80 }}
            onEscapeKeyDown={guardCompositionEscape((event) => {
              if (event.repeat) return event.preventDefault();
            })}
            aria-label={label}
          >
            <header className="nf-tasks-header">
              <strong>{label}</strong>
              <span>{t("tasks.summary", { running, queued })}</span>
            </header>
            {tasks.length === 0 ? (
              <p className="nf-tasks-empty">{t("tasks.empty")}</p>
            ) : (
              <ul className="nf-tasks-list">
                {tasks.map(({ node, lifecycle }) => {
                  const title = node.title || t(`media.${node.type}`);
                  return (
                    <li key={node.id} className="nf-tasks-row" data-task-node={node.id}>
                      <button
                        type="button"
                        className="nf-tasks-locate"
                        title={t("tasks.locate")}
                        onClick={() => onLocate(node.id)}
                      >
                        <FlowIcon name={NODE_ICONS[node.type]} />
                        <span className="nf-tasks-text">
                          <span className="nf-tasks-title">{title}</span>
                          <span className="nf-tasks-status" data-status={lifecycle.kind}>
                            {lifecycle.labelKey ? t(lifecycle.labelKey) : ""}
                          </span>
                          <span
                            className="nf-tasks-progress"
                            data-status={lifecycle.kind}
                            aria-hidden="true"
                          >
                            <span />
                          </span>
                        </span>
                      </button>
                      {lifecycle.canCancel && (
                        <button
                          type="button"
                          className="nf-tasks-cancel"
                          data-task-cancel="true"
                          aria-label={t("tasks.cancel", { title })}
                          disabled={disabled}
                          onClick={() => onCancel(node.id)}
                        >
                          {t("cancel")}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Popover.Content>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}
