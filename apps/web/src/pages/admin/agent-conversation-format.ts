import type {
  AdminAgentConversationDetail,
  AdminAgentConversationEvent,
  AdminAgentConversationMessage,
  AdminAgentConversationProjectDetail,
  AdminAgentConversationStep,
  AdminAgentConversationSummary,
  AgentRunStatus,
} from "@repo/shared";

export function getAgentRunStatusVariant(status: AgentRunStatus) {
  if (status === "failed") return "destructive" as const;
  if (status === "running" || status === "awaiting_input" || status === "limit_reached") {
    return "secondary" as const;
  }
  return "outline" as const;
}

export function formatAgentDuration(durationMs: number): string {
  if (durationMs < 1_000) return `${durationMs}ms`;
  const seconds = durationMs / 1_000;
  if (seconds < 60) return `${seconds.toFixed(seconds >= 10 ? 0 : 1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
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

type ProjectConversationMessage = AdminAgentConversationProjectDetail["messages"][number];

export type AgentProjectConversationTurn = {
  id: string;
  occurredAt: string;
  run: AdminAgentConversationSummary | null;
  messages: ProjectConversationMessage[];
  inferredMessageIds: string[];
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
  for (const event of detail.events) {
    if (event.type !== "steering_applied") continue;
    if (entries.some((entry) => entry.id === event.payload.userMessageId)) continue;
    entries.push({
      id: event.payload.userMessageId,
      role: "user",
      source: "linked_message",
      content: event.payload.content,
      createdAt: event.payload.createdAt,
    });
  }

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

export function buildProjectConversationTurns(
  detail: AdminAgentConversationProjectDetail,
  includeUnlinkedMessages: boolean,
): AgentProjectConversationTurn[] {
  const visibleRunIds = new Set(detail.runs.map((run) => run.id));
  const messagesByRun = new Map<string, ProjectConversationMessage[]>();
  const inferredMessageIdsByRun = new Map<string, string[]>();
  const unlinkedMessages: ProjectConversationMessage[] = [];
  let activeRunId: string | null = null;

  for (const message of detail.messages) {
    if (message.runId) {
      if (!visibleRunIds.has(message.runId)) {
        activeRunId = null;
        continue;
      }

      const messages = messagesByRun.get(message.runId) ?? [];
      messages.push(message);
      messagesByRun.set(message.runId, messages);
      activeRunId = message.runId;
      continue;
    }

    if (message.role === "assistant" && activeRunId) {
      const messages = messagesByRun.get(activeRunId) ?? [];
      messages.push(message);
      messagesByRun.set(activeRunId, messages);
      const inferredMessageIds = inferredMessageIdsByRun.get(activeRunId) ?? [];
      inferredMessageIds.push(message.id);
      inferredMessageIdsByRun.set(activeRunId, inferredMessageIds);
      continue;
    }

    activeRunId = null;
    if (includeUnlinkedMessages) unlinkedMessages.push(message);
  }

  const turns: AgentProjectConversationTurn[] = detail.runs.map((run) => {
    const messages = messagesByRun.get(run.id) ?? [];
    return {
      id: run.id,
      occurredAt: messages[0]?.createdAt ?? run.createdAt,
      run,
      messages,
      inferredMessageIds: inferredMessageIdsByRun.get(run.id) ?? [],
    };
  });

  for (const message of unlinkedMessages) {
    turns.push({
      id: `message:${message.id}`,
      occurredAt: message.createdAt,
      run: null,
      messages: [message],
      inferredMessageIds: [],
    });
  }

  return turns.sort((left, right) => {
    const timeDifference = Date.parse(left.occurredAt) - Date.parse(right.occurredAt);
    return timeDifference || left.id.localeCompare(right.id);
  });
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
