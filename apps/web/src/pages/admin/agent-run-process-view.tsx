import { Badge } from "@/components/ui/badge";
import { formatCount, formatDateTime } from "@/i18n/format";
import type { AdminAgentConversationEvent } from "@repo/shared";
import { useTranslation } from "react-i18next";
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

function eventSummary(event: AdminAgentConversationEvent): ProcessSummary {
  switch (event.type) {
    case "text_segment":
      return {
        title: `${event.payload.role ?? "assistant"} · text`,
        detail: event.payload.text.replace(/\s+/g, " ").slice(0, 160),
        status: null,
      };
    case "tool_call":
      return {
        title: `tool · ${event.payload.toolName}`,
        detail: event.payload.toolCallId,
        status: "called",
      };
    case "tool_status":
      return {
        title: `tool · ${event.payload.toolName}`,
        detail: event.payload.error ?? event.payload.toolCallId ?? null,
        status: event.payload.status,
      };
    case "canvas_change":
      return {
        title: `canvas · ${event.payload.action}`,
        detail: event.payload.summary ?? event.payload.shapeIds.join(", "),
        status: null,
      };
    case "media_result":
      return {
        title: `media · ${event.payload.mediaType}`,
        detail: event.payload.prompt ?? event.payload.name ?? event.payload.mediaId ?? null,
        status: "ready",
      };
    case "confirmation_request":
      return {
        title: `confirmation · ${event.payload.toolName ?? event.payload.confirmationId}`,
        detail: event.payload.message,
        status: event.payload.status ?? "pending",
      };
    case "error":
      return { title: "error", detail: event.payload.message, status: "error" };
    case "suggestion":
      return { title: "suggestion", detail: event.payload.text, status: null };
  }
}

function rawRecord(item: AgentConversationTimelineItem): unknown {
  return item.record;
}

function ReadonlyEvidence({ value }: { value: unknown }) {
  return (
    <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-5 text-muted-foreground">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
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

  return (
    <ol className="relative space-y-0 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-px before:bg-border">
      {items.map((item) => {
        let summary: ProcessSummary;
        if (item.kind === "event") {
          summary = eventSummary(item.record);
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
                    <p className="break-words text-xs leading-5 text-muted-foreground">
                      {summary.detail}
                    </p>
                  ) : null}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(item.createdAt, language)}
                </time>
              </header>
              <details className="group mt-2">
                <summary className="w-fit cursor-pointer text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                  {t("agentConversations.detail.tabs.rawJson")}
                </summary>
                <ReadonlyEvidence value={rawRecord(item)} />
              </details>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
