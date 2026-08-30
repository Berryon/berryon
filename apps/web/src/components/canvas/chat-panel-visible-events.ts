import type { AgentEvent } from "@repo/shared";

export function getVisibleAgentEvents(events: AgentEvent[], hasChatHistory: boolean): AgentEvent[] {
  // Persisted messages own the user-facing timeline. Runtime events are only a
  // recovery fallback when no message history exists; appending them after
  // messages makes an older Agent run look attached to a newer direct generation.
  if (hasChatHistory) return [];

  return events.filter((event) => {
    if (event.type === "tool_call") return false;
    if (event.type === "tool_status" && event.payload.errorCode?.startsWith("MODEL_")) {
      return false;
    }
    return true;
  });
}
