import {
  BrainIcon,
  CaretRightIcon,
  CircleIcon,
  EyeIcon,
  ImageSquareIcon,
  PencilSimpleIcon,
  PuzzlePieceIcon,
  SparkleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { ActionStatus } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Shimmer } from "@/components/ui/shimmer";
import { cn } from "@/lib/utils";
import type { MessageRunState } from "@/stores/agent-store-types";
import { getToolLabel } from "./agent-event-cards";

export type AgentProcessStep = {
  id: string;
  title: string;
  description?: string;
  duration?: string;
  status: "complete" | "active" | "pending" | "error" | "blocked";
  kind: "observe" | "edit" | "generate" | "respond" | "skill";
  webSearch?: ActionStatus["webSearch"];
  webFetch?: ActionStatus["webFetch"];
};

export type AgentProcessTraceModel = {
  summary: string;
  duration?: string;
  status: "complete" | "active" | "error" | "incomplete" | "cancelled" | "blocked";
  steps: AgentProcessStep[];
  sourceLabel?: string;
};

const stepIcons = {
  observe: EyeIcon,
  edit: PencilSimpleIcon,
  generate: ImageSquareIcon,
  respond: SparkleIcon,
  skill: PuzzlePieceIcon,
};

export function buildAgentProcessTrace(
  actions: ActionStatus[],
  working: boolean,
  failed: boolean,
  t: (key: string, options?: Record<string, unknown>) => string,
  run?: MessageRunState,
): AgentProcessTraceModel | null {
  const waiting = run?.status === "awaiting_input";
  const terminal = run && run.status !== "running" && !waiting;
  if (actions.length === 0 && (!terminal || run.status === "completed")) return null;
  working = working && !terminal && !waiting;
  const steps: AgentProcessStep[] = actions.map((action, index) => {
    let status: AgentProcessStep["status"] = "pending";
    if (action.status === "success") status = "complete";
    else if (action.errorCode === "INSUFFICIENT_BALANCE" && run?.status === "blocked")
      status = "blocked";
    else if (action.status === "error") status = "error";
    else if (working) status = "active";
    let description = t(`agentEvents.toolStatus.${action.status}`, { tool: "" }).trim();
    if (action.taskId && action.status === "success")
      description = t("agentEvents.process.submitted");
    if (status === "pending") description = t("agentEvents.process.unconfirmed");
    if (status === "blocked") description = t("agentEvents.process.blocked");
    let kind: AgentProcessStep["kind"] = "edit";
    if (
      [
        "read_canvas",
        "inspect_task",
        "web_search",
        "web_fetch",
        "fs_list",
        "fs_read",
        "fs_grep",
        "read_flow",
        "inspect_media",
        "list_models",
      ].includes(action.type)
    )
      kind = "observe";
    if (["generate_image", "generate_video", "run_nodes", "edit_media"].includes(action.type))
      kind = "generate";
    if (["skill", "skill_read", "skill_search", "search_tools"].includes(action.type))
      kind = "skill";
    return {
      id: action.toolCallId ?? String(index),
      title: getToolLabel(action.type, action.labelKey, t),
      status,
      kind,
      description,
      duration:
        action.durationMs === undefined || action.durationMs < 100
          ? undefined
          : `${(action.durationMs / 1000).toFixed(1)}s`,
      webSearch: action.webSearch,
      webFetch: action.webFetch,
    };
  });
  let summary = t("agentEvents.process.history", { count: steps.length });
  let status: AgentProcessTraceModel["status"] = "complete";
  if (working) {
    status = "active";
    summary =
      [...steps].reverse().find((step) => step.status === "active")?.title ??
      t("agentEvents.process.responding");
  } else if (run?.status === "blocked") {
    status = "blocked";
    summary = t("agentEvents.process.blocked");
  } else if (run?.status === "cancelled") {
    status = "cancelled";
    summary = t("agentEvents.process.cancelled");
  } else if (run?.status === "interrupted") {
    status = "incomplete";
    summary = t("agentEvents.process.interrupted");
  } else if (run?.status === "limit_reached") {
    status = "error";
    summary = t("agentEvents.process.limitReached");
  } else if (run?.status === "failed" || failed) {
    status = "error";
    summary = t("agentEvents.process.failed");
  } else if (steps.some((step) => step.status === "pending") || run?.status === "running") {
    status = "incomplete";
    summary = t("agentEvents.process.unconfirmed");
  } else if (!run && steps.some((step) => step.status === "error")) {
    status = "error";
    summary = t("agentEvents.process.failed");
  }
  return { summary, status, steps };
}

function TraceIcon({ status }: { status: AgentProcessTraceModel["status"] }) {
  if (status === "error") {
    return <WarningCircleIcon className="size-3.5 text-destructive" />;
  }
  return <BrainIcon className="size-3.5" />;
}

function StepIcon({ step }: { step: AgentProcessStep }) {
  if (step.status === "error") {
    return <WarningCircleIcon className="size-3.5 text-destructive" />;
  }
  if (step.status === "pending" || step.status === "blocked") {
    return <CircleIcon className="size-3.5 opacity-40" />;
  }

  const KindIcon = stepIcons[step.kind];
  return <KindIcon className="size-3.5" />;
}

function ProcessStep({ step }: { step: AgentProcessStep }) {
  const { t } = useTranslation("canvas");
  const content = (
    <>
      <span className="mt-px shrink-0">
        <StepIcon step={step} />
      </span>
      <p className="min-w-0 flex-1 leading-5">
        <Shimmer active={step.status === "active"} className="text-foreground/90">
          {step.title}
        </Shimmer>
        {step.description ? <span className="ml-1.5">· {step.description}</span> : null}
      </p>
      {step.duration ? (
        <span className="shrink-0 font-mono text-[10px] leading-5 opacity-70">{step.duration}</span>
      ) : null}
    </>
  );
  const rowClassName = cn(
    "flex min-w-0 items-start gap-2 text-xs text-muted-foreground",
    step.status === "active" && "text-foreground",
    step.status === "pending" && "opacity-55",
  );

  const sources = step.webFetch ? [step.webFetch.source] : step.webSearch?.sources;
  if (!sources) return <li className={cn(rowClassName, "py-1")}>{content}</li>;

  return (
    <li
      className={cn(
        "py-1 text-xs text-muted-foreground",
        step.status === "active" && "text-foreground",
      )}
    >
      <details
        className="group"
        data-agent-process-step-details={step.webFetch ? "web-fetch" : "web-search"}
      >
        <summary
          className={cn(
            rowClassName,
            "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          )}
        >
          {content}
          <CaretRightIcon className="mt-1 size-3 shrink-0 transition-transform group-open:rotate-90" />
        </summary>
        <div
          data-agent-search-sources={step.webSearch ? "" : undefined}
          data-agent-fetch-source={step.webFetch ? "" : undefined}
          className="ml-[22px] pt-1.5 text-[11px] leading-4"
        >
          {sources.length ? (
            <ul className="space-y-1">
              {sources.map((source) => (
                <li key={source.url} className="wrap-break-word">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    {source.title}
                  </a>
                  {source.siteName ? (
                    <span className="ml-1 opacity-70">· {source.siteName}</span>
                  ) : null}
                  {source.imageAlt ? (
                    <p className="mt-0.5 text-[10px] opacity-75">{source.imageAlt}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("agent.searchEmpty")}</p>
          )}
          <p className="mt-1.5">{t("agent.searchRights")}</p>
        </div>
      </details>
    </li>
  );
}

export function AgentProcessTrace({ trace }: { trace: AgentProcessTraceModel }) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  return (
    <Accordion
      type="single"
      collapsible
      value={(expanded ?? trace.status === "active") ? "process" : ""}
      onValueChange={(value) => setExpanded(value === "process")}
      className="w-full"
      data-agent-process-status={trace.status}
      title={trace.sourceLabel}
    >
      <AccordionItem value="process" className="border-0">
        <AccordionTrigger className="gap-2 px-0 py-1.5 text-left text-muted-foreground hover:no-underline">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <TraceIcon status={trace.status} />
            <Shimmer active={trace.status === "active"} className="truncate text-xs font-normal">
              {trace.summary}
            </Shimmer>
            {trace.duration ? (
              <span className="shrink-0 font-mono text-[10px] opacity-70">{trace.duration}</span>
            ) : null}
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-1 pl-[7px]">
          <ol className="border-muted-foreground/20 border-l pl-3">
            {trace.steps.map((step) => (
              <ProcessStep key={step.id} step={step} />
            ))}
          </ol>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
