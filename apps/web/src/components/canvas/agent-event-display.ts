import type {
  AgentCanvasChangeEvent,
  AgentErrorEvent,
  AgentEvent,
  AgentMediaResultEvent,
  AgentSuggestionEvent,
  AgentTextSegmentEvent,
  AgentToolStatusEvent,
} from "@repo/shared";

type AgentDisplayEvent =
  | AgentToolStatusEvent
  | AgentMediaResultEvent
  | AgentCanvasChangeEvent
  | AgentErrorEvent
  | AgentTextSegmentEvent
  | AgentSuggestionEvent;

export type AgentEventDisplayItem =
  | { type: "tool_status"; event: AgentToolStatusEvent; count: number }
  | { type: "media_result"; event: AgentMediaResultEvent; count: number }
  | { type: "canvas_change"; event: AgentCanvasChangeEvent; count: number }
  | { type: "error"; event: AgentErrorEvent; count: number }
  | { type: "text_segment"; event: AgentTextSegmentEvent; count: number }
  | { type: "suggestion"; event: AgentSuggestionEvent; count: number };

const CANVAS_TOOL_NAMES = new Set([
  "create_script",
  "update_script",
  "move_shape",
  "delete_shape",
  "select_shape",
  "arrange_shapes",
]);

export function getAgentEventDisplayItems(events: AgentEvent[]): AgentEventDisplayItem[] {
  const items: AgentEventDisplayItem[] = [];
  const groupIndexByKey = new Map<string, number>();
  const hasCanvasChange = events.some((event) => event.type === "canvas_change");
  const latestToolStatusByCallId = new Map<string, AgentToolStatusEvent>();
  for (const event of events) {
    if (event.type === "tool_status" && event.payload.toolCallId) {
      latestToolStatusByCallId.set(event.payload.toolCallId, event);
    }
  }

  for (const event of events) {
    if (
      event.type === "tool_status" &&
      event.payload.toolCallId &&
      latestToolStatusByCallId.get(event.payload.toolCallId) !== event
    ) {
      continue;
    }
    const displayEvent = toDisplayEvent(event, hasCanvasChange);
    if (!displayEvent) continue;

    const key = getDisplayGroupKey(displayEvent);
    if (!key) {
      items.push(toDisplayItem(displayEvent));
      continue;
    }

    const existingIndex = groupIndexByKey.get(key);
    if (existingIndex === undefined) {
      groupIndexByKey.set(key, items.length);
      items.push(toDisplayItem(displayEvent));
      continue;
    }

    items[existingIndex] = mergeDisplayItem(items[existingIndex], displayEvent);
  }

  return items;
}

function toDisplayEvent(event: AgentEvent, hasCanvasChange: boolean): AgentDisplayEvent | null {
  if (
    event.type === "tool_call" ||
    event.type === "flow_proposal" ||
    event.type === "steering_applied" ||
    event.type === "question"
  ) {
    return null;
  }

  if (event.type === "tool_status" && shouldSuppressToolStatus(event, hasCanvasChange)) {
    return null;
  }

  return event;
}

function shouldSuppressToolStatus(event: AgentToolStatusEvent, hasCanvasChange: boolean): boolean {
  if (event.payload.status !== "success") return false;
  if (!hasCanvasChange) return false;
  return event.payload.mutatesCanvas === true || CANVAS_TOOL_NAMES.has(event.payload.toolName);
}

function getDisplayGroupKey(event: AgentDisplayEvent): string | null {
  if (event.type === "tool_status") {
    const taskKey = event.payload.taskId ?? "";
    const errorKey = event.payload.error ?? "";
    return `tool_status:${event.payload.toolName}:${event.payload.status}:${taskKey}:${errorKey}`;
  }

  if (event.type === "canvas_change") {
    return `canvas_change:${event.payload.action}`;
  }

  if (event.type === "error") {
    return `error:${event.payload.code ?? ""}:${event.payload.message}`;
  }

  return null;
}

function toDisplayItem(event: AgentDisplayEvent): AgentEventDisplayItem {
  return { type: event.type, event, count: 1 } as AgentEventDisplayItem;
}

function mergeDisplayItem(
  item: AgentEventDisplayItem,
  event: AgentDisplayEvent,
): AgentEventDisplayItem {
  if (item.type === "canvas_change" && event.type === "canvas_change") {
    return {
      ...item,
      count: item.count + 1,
      event: {
        ...item.event,
        id: item.event.id,
        payload: {
          ...item.event.payload,
          shapeIds: uniqueStrings([...item.event.payload.shapeIds, ...event.payload.shapeIds]),
          summary:
            item.event.payload.summary === event.payload.summary
              ? item.event.payload.summary
              : undefined,
        },
      },
    };
  }

  if (item.type === event.type) {
    return { ...item, count: item.count + 1 } as AgentEventDisplayItem;
  }

  return item;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}
