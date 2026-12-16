import type { AgentMessageSegment } from "@repo/shared";

export function withOccurrenceKeys<T>(items: readonly T[], identify: (item: T) => string) {
  const counts = new Map<string, number>();
  return items.map((item) => {
    const id = identify(item);
    const occurrence = counts.get(id) ?? 0;
    counts.set(id, occurrence + 1);
    return { item, key: `${occurrence}:${id}` };
  });
}

export function keyedMessageSegments<T extends AgentMessageSegment>(segments: readonly T[]) {
  return withOccurrenceKeys(segments, (segment) => {
    switch (segment.type) {
      case "action":
        return `action:${segment.action.toolCallId ?? segment.action.type}`;
      case "generation_task":
        return `task:${segment.taskId}`;
      case "question":
        return `question:${segment.question.id}`;
      case "skill":
        return `skill:${segment.skill.id}`;
      case "references":
      case "pins":
        return `${segment.type}:${JSON.stringify(segment.items.map((item) => item.id))}`;
      case "brand_kit":
        return `brand:${segment.brandKitId}`;
      default:
        return segment.type;
    }
  });
}
