import type { AgentEvent } from "@repo/shared";

const GENERATION_TOOL_EVENT_NAMES = new Set([
  "generate_image",
  "generate_video",
  "create_character",
]);

export function getVisibleAgentEvents(events: AgentEvent[], hasChatHistory: boolean): AgentEvent[] {
  return events.filter((event) => {
    if (event.type === "tool_call") return false;
    if (hasChatHistory && event.type === "text_segment") return false;
    if (event.type === "tool_status" && event.payload.errorCode === "MODEL_TOOL_INPUT_INVALID") {
      return false;
    }
    if (
      hasChatHistory &&
      event.type === "tool_status" &&
      GENERATION_TOOL_EVENT_NAMES.has(event.payload.toolName)
    ) {
      return false;
    }
    if (hasChatHistory && event.type === "media_result") return false;
    return true;
  });
}
