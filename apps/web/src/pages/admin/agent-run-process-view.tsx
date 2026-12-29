import type { AdminAgentConversationEvent, AgentQuestion } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { formatCount, formatDateTime } from "@/i18n/format";
import type { AgentConversationTimelineItem } from "./agent-conversation-format";

type Language = "en" | "zh-CN";

type ProcessSummary = {
  title: string;
  detail: string | null;
  status: string | null;
};

function tokenTotal(usage: unknown): number | null {
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return null;
  const record = usage as Record<string, unknown>;
  const keyGroups = [
    ["input_tokens", "inputTokens"],
    ["output_tokens", "outputTokens"],
    ["cache_creation_input_tokens", "cacheCreationInputTokens"],
    ["cache_read_input_tokens", "cacheReadInputTokens"],
  ];
  const values = keyGroups.flatMap((keys) => {
    const value = keys.map((key) => record[key]).find((candidate) => typeof candidate === "number");
    return typeof value === "number" && Number.isFinite(value) ? [value] : [];
  });
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) : null;
}

function stepSummary(
  item: Extract<AgentConversationTimelineItem, { kind: "step" }>,
  title: string,
  language: Language,
): ProcessSummary {
  const tokens = tokenTotal(item.record.usage);
  return {
    title,
    detail: [
      item.record.provider,
      item.record.model,
      item.record.stopReason,
      tokens === null ? null : `${formatCount(tokens, language)} tokens`,
    ]
      .filter(Boolean)
      .join(" · "),
    status: item.record.stopReason,
  };
}

function eventSummary(
  event: AdminAgentConversationEvent,
  labels: Record<AdminAgentConversationEvent["type"], string>,
  questionStatusLabel: (status: AgentQuestion["status"]) => string,
): ProcessSummary {
  switch (event.type) {
    case "text_segment":
      return {
        title: `${event.payload.role ?? "assistant"} · ${labels.text_segment}`,
        detail: event.payload.text.replace(/\s+/g, " ").slice(0, 160),
        status: null,
      };
    case "tool_call":
      return {
        title: `${labels.tool_call} · ${event.payload.toolName}`,
        detail: event.payload.toolCallId,
        status: "called",
      };
    case "tool_status":
      return {
        title: `${labels.tool_status} · ${event.payload.toolName}`,
        detail: event.payload.error ?? event.payload.toolCallId ?? null,
        status: event.payload.status,
      };
    case "canvas_change":
      return {
        title: `${labels.canvas_change} · ${event.payload.action}`,
        detail: event.payload.summary ?? event.payload.shapeIds.join(", "),
        status: null,
      };
    case "media_result":
      return {
        title: `${labels.media_result} · ${event.payload.mediaType}`,
        detail: event.payload.prompt ?? event.payload.name ?? event.payload.mediaId ?? null,
        status: "ready",
      };
    case "error":
      return { title: labels.error, detail: event.payload.message, status: "error" };
    case "question":
      return {
        title: labels.question,
        detail: event.payload.question.question.prompt,
        status: questionStatusLabel(event.payload.question.status),
      };
    case "flow_proposal":
      return {
        title: labels.flow_proposal,
        detail:
          event.payload._type === "request_flow_run"
            ? event.payload.nodeIds.join(", ")
            : event.payload.lines.map((line) => line.nodeId).join(", ") || null,
        status: null,
      };
    case "suggestion":
      return { title: labels.suggestion, detail: event.payload.text, status: null };
    case "steering_applied":
      return {
        title: labels.steering_applied,
        detail: event.payload.content
          .flatMap((segment) => (segment.type === "text" ? [segment.content] : []))
          .join(" ")
          .replace(/\s+/g, " ")
          .slice(0, 160),
        status: null,
      };
  }
}

export function AgentRunProcessView({
  items,
  language,
}: {
  items: AgentConversationTimelineItem[];
  language: Language;
}) {
  const { t } = useTranslation("admin");
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t("agentConversations.detail.noTimeline")}
      </p>
    );
  }
  const labels = {
    text_segment: t("agentConversations.detail.process.text"),
    tool_call: t("agentConversations.detail.process.toolCall"),
    tool_status: t("agentConversations.detail.process.toolResult"),
    canvas_change: t("agentConversations.detail.process.canvasChange"),
    media_result: t("agentConversations.detail.process.mediaResult"),
    error: t("agentConversations.detail.process.error"),
    question: t("agentConversations.detail.question.title"),
    flow_proposal: t("agentConversations.detail.process.suggestion"),
    suggestion: t("agentConversations.detail.process.suggestion"),
    steering_applied: t("agentConversations.detail.process.steeringApplied"),
  };

  return (
    <ol className="relative space-y-0 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-px before:bg-border">
      {items.map((item) => {
        let summary: ProcessSummary;
        if (item.kind === "event") {
          summary = eventSummary(item.record, labels, (status) =>
            t(`agentConversations.detail.question.${status}`),
          );
        } else {
          summary = stepSummary(
            item,
            t("agentConversations.detail.step", {
              turn: item.record.turnIndex + 1,
            }),
            language,
          );
        }

        return (
          <li key={`${item.kind}:${item.id}`} className="relative pb-5 pl-7 last:pb-0">
            <span className="absolute left-0 top-4 h-[15px] w-[15px] rounded-full border-4 border-background bg-foreground" />
            <article className="rounded-xl border border-border bg-card px-4 py-3">
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-mono text-xs font-semibold">{summary.title}</h4>
                    {summary.status ? <Badge variant="outline">{summary.status}</Badge> : null}
                  </div>
                  {summary.detail ? (
                    <p className="wrap-break-word text-xs leading-5 text-muted-foreground">
                      {summary.detail}
                    </p>
                  ) : null}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(item.createdAt, language)}
                </time>
              </header>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
