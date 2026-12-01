import { env } from "@/env";
import type { CanvasActionAck } from "./agent-sse-events";

export async function postCanvasActionAck({ boardSave, ...ack }: CanvasActionAck): Promise<void> {
  let lastError: unknown;
  const retryDelaysMs = [0, 50, 100, 200, 400, 800];
  for (const delayMs of retryDelaysMs) {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    try {
      const response = await fetch(`${env.VITE_API_URL}/api/agent/actions/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(ack),
      });
      if (boardSave && response.status === 400) {
        if (ack.success) {
          return postCanvasActionAck({
            ...ack,
            boardSave,
            success: false,
            error: "Board save rejected",
          });
        }
        console.warn("[Agent] Board failure acknowledgement rejected", ack.toolCallId);
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn("[Agent] Failed to persist canvas action acknowledgement:", lastError);
  throw lastError;
}
