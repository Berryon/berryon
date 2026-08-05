import type {
  AdminAgentConversationDetail,
  AdminAgentConversationEvent,
  AdminAgentConversationMessage,
  AdminAgentConversationStep,
  AgentRunStatus,
} from "@repo/shared";

export function getAgentRunStatusVariant(status: AgentRunStatus) {
  if (status === "failed") return "destructive" as const;
  if (status === "running" || status === "limit_reached" || status === "waiting_for_confirmation") {
    return "secondary" as const;
  }
  return "outline" as const;
}

export type AgentConversationTranscriptEntry = {
  id: string;
  role: "user" | "assistant";
  source: "linked_message" | "event_fallback";
  content: AdminAgentConversationMessage["content"];
  createdAt: string;
};

export type AgentConversationTimelineItem =
  | {
      kind: "event";
      id: string;
      createdAt: string;
      record: AdminAgentConversationEvent;
    }
  | {
      kind: "step";
      id: string;
      createdAt: string;
      record: AdminAgentConversationStep;
    };

type AgentTextSegmentEvent = Extract<AdminAgentConversationEvent, { type: "text_segment" }>;

function linkedMessageEntry(
  message: AdminAgentConversationMessage,
): AgentConversationTranscriptEntry {
  return {
    id: message.id,
    role: message.role,
    source: "linked_message",
    content: message.content,
    createdAt: message.createdAt,
  };
}

export function buildConversationTranscript(
  detail: AdminAgentConversationDetail,
): AgentConversationTranscriptEntry[] {
  const entries: AgentConversationTranscriptEntry[] = [];
  if (detail.userMessage) entries.push(linkedMessageEntry(detail.userMessage));

  if (detail.assistantMessage) {
    entries.push(linkedMessageEntry(detail.assistantMessage));
    return entries;
  }

  const assistantEvents = detail.events.filter(
    (event): event is AgentTextSegmentEvent =>
      event.type === "text_segment" && event.payload.role === "assistant",
  );
  const firstAssistantEvent = assistantEvents[0];
  if (!firstAssistantEvent) return entries;

  entries.push({
    id: `fallback:${detail.run.id}`,
    role: "assistant",
    source: "event_fallback",
    content: assistantEvents.map((event) => ({ type: "text", content: event.payload.text })),
    createdAt: firstAssistantEvent.createdAt,
  });
  return entries;
}

export function buildConversationTimeline(
  events: AdminAgentConversationEvent[],
  steps: AdminAgentConversationStep[],
): AgentConversationTimelineItem[] {
  const records = [
    ...events.map((record) => ({
      item: { kind: "event" as const, id: record.id, createdAt: record.createdAt, record },
      order: record.sequence,
    })),
    ...steps.map((record, index) => ({
      item: { kind: "step" as const, id: record.id, createdAt: record.createdAt, record },
      order: (events.at(-1)?.sequence ?? 0) + index + 1,
    })),
  ];

  return records
    .sort((left, right) => {
      const timeDifference = Date.parse(left.item.createdAt) - Date.parse(right.item.createdAt);
      return timeDifference || left.order - right.order;
    })
    .map(({ item }) => item);
}

export function getPromptPreview(
  content: AdminAgentConversationMessage["content"] | null | undefined,
  maxLength = 120,
): string | null {
  const text = content
    ?.filter((segment) => segment.type === "text")
    .map((segment) => segment.content)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  if (text.length <= maxLength) return text;
  if (maxLength <= 1) return "…";
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

export function serializeSanitizedAgentConversationDetail(detail: AdminAgentConversationDetail): {
  content: string;
  filename: string;
} {
  return {
    content: `${JSON.stringify(detail, null, 2)}\n`,
    filename: `berryon-agent-run-${detail.run.id}.json`,
  };
}
