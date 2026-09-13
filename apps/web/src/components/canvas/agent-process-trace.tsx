import {
  BookOpenIcon,
  BrainIcon,
  CircleIcon,
  EyeIcon,
  ImageSquareIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  SparkleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { ActionStatus } from "@repo/shared";
import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Shimmer } from "@/components/ui/shimmer";
import { cn } from "@/lib/utils";
import { getToolLabel } from "./agent-event-cards";

export type AgentProcessStep = {
  id: string;
  title: string;
  description?: string;
  duration?: string;
  status: "complete" | "active" | "pending" | "error";
  kind: "observe" | "edit" | "generate" | "respond" | "skill" | "search";
};

export type AgentProcessTraceModel = {
  summary: string;
  duration?: string;
  status: "complete" | "active" | "error";
  steps: AgentProcessStep[];
  sourceLabel?: string;
};

const stepIcons = {
  observe: EyeIcon,
  edit: PencilSimpleIcon,
  generate: ImageSquareIcon,
  respond: SparkleIcon,
  skill: BookOpenIcon,
  search: MagnifyingGlassIcon,
};

export function buildAgentProcessTrace(
  actions: ActionStatus[],
  working: boolean,
  failed: boolean,
  t: (key: string, options?: Record<string, unknown>) => string,
): AgentProcessTraceModel | null {
  if (actions.length === 0) return null;
  const steps: AgentProcessStep[] = actions.map((action, index) => {
    let status: AgentProcessStep["status"] = "pending";
    if (action.status === "success") status = "complete";
    else if (action.status === "error") status = "error";
    else if (working) status = "active";
    let description = t(`agentEvents.toolStatus.${action.status}`, { tool: "" }).trim();
    if (action.taskId && action.status === "success")
      description = t("agentEvents.process.submitted");
    if (status === "pending") description = t("agentEvents.process.unconfirmed");
    let kind: AgentProcessStep["kind"] = "edit";
    if (action.type === "read_canvas" || action.type === "inspect_task") kind = "observe";
    if (action.type === "generate_image" || action.type === "generate_video") kind = "generate";
    if (action.type === "skill" || action.type === "skill_read") kind = "skill";
    if (action.type === "skill_search") kind = "search";
    return {
      id: action.toolCallId ?? String(index),
      title: getToolLabel(action.type, action.labelKey, t),
      status,
      kind,
      description,
      duration:
        action.durationMs === undefined ? undefined : `${(action.durationMs / 1000).toFixed(1)}s`,
    };
  });
  let summary = t("agentEvents.process.history", { count: steps.length });
  let status: AgentProcessTraceModel["status"] = "complete";
  if (working) {
    status = "active";
    summary =
      [...steps].reverse().find((step) => step.status === "active")?.title ??
      t("agentEvents.process.responding");
  } else if (failed || steps.some((step) => step.status === "error")) {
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
  if (step.status === "pending") {
    return <CircleIcon className="size-3.5 opacity-40" />;
  }

  const KindIcon = stepIcons[step.kind];
  return <KindIcon className="size-3.5" />;
}

function ProcessStep({ step }: { step: AgentProcessStep }) {
  return (
    <li
      className={cn(
        "flex min-w-0 items-start gap-2 py-1 text-xs text-muted-foreground",
        step.status === "active" && "text-foreground",
        step.status === "pending" && "opacity-55",
      )}
    >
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
