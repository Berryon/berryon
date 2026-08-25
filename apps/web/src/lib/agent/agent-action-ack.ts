import { env } from "@/env";
import type { CanvasActionAck } from "./agent-sse-events";

export async function postCanvasActionAck(ack: CanvasActionAck): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${env.VITE_API_URL}/api/agent/actions/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(ack),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn("[Agent] Failed to persist canvas action acknowledgement:", lastError);
  throw lastError;
}
