import type { AgentComposerSegment } from "@repo/shared";
import type { ChatMessage } from "@/stores/use-agent-store";

export function getAgentRetryContent(
  messages: ChatMessage[],
  assistantIndex: number,
): AgentComposerSegment[] {
  for (let index = assistantIndex - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "user") continue;
    return message.segments.flatMap((segment): AgentComposerSegment[] => {
      if (segment.type === "text") {
        return segment.content
          ? [
              {
                type: "text",
                content: segment.content,
                ...(segment.inspiration ? { inspiration: segment.inspiration } : {}),
              },
            ]
          : [];
      }
      if (segment.type === "skill") return [{ type: "skill", skillId: segment.skill.id }];
      if (segment.type === "pins")
        return [{ type: "pins", items: segment.items.map(({ source: _source, ...pin }) => pin) }];
      if (segment.type !== "references") return [];
      const items = segment.items.flatMap((item) =>
        item.url
          ? [
              {
                id: item.id,
                url: item.url,
                label: item.label?.trim() || "Reference",
              },
            ]
          : [],
      );
      return items.length > 0 ? [{ type: "references", items }] : [];
    });
  }
  return [];
}
