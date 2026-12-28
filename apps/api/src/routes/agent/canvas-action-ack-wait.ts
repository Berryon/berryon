import {
  type AgentContextInput,
  type FlowAgentEditResult,
  flowAgentEditResultSchema,
} from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentEvents } from "../../db/schema";
import { waitForRealtimeMatch } from "../../lib/realtime-bus";

export interface CanvasActionAckResult {
  status: "success" | "error";
  error?: string;
  canvasContext?: AgentContextInput;
  flowResult?: FlowAgentEditResult;
}

const SAFETY_POLL_FALLBACK_MS = 2_000;

export async function waitForCanvasActionAcks(input: {
  runId: string;
  projectId: string;
  userId: string;
  toolCallIds: string[];
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<Map<string, CanvasActionAckResult> | null> {
  const deadline = Date.now() + (input.timeoutMs ?? 30_000);
  const requestedToolCallIds = new Set(input.toolCallIds);

  while (!input.signal?.aborted && Date.now() < deadline) {
    const rows = await db
      .select({ payload: agentEvents.payload })
      .from(agentEvents)
      .where(
        and(
          eq(agentEvents.runId, input.runId),
          eq(agentEvents.projectId, input.projectId),
          eq(agentEvents.userId, input.userId),
          eq(agentEvents.type, "tool_status"),
        ),
      )
      .orderBy(asc(agentEvents.sequence));
    const results = new Map<string, CanvasActionAckResult>();
    for (const row of rows) {
      const payload = row.payload as {
        toolCallId?: unknown;
        status?: unknown;
        error?: unknown;
        canvasContext?: unknown;
        flowResult?: unknown;
      };
      const flowResult = flowAgentEditResultSchema.safeParse(payload.flowResult);
      if (
        typeof payload.toolCallId === "string" &&
        requestedToolCallIds.has(payload.toolCallId) &&
        (payload.status === "success" || payload.status === "error")
      ) {
        results.set(payload.toolCallId, {
          status: payload.status,
          ...(typeof payload.error === "string" ? { error: payload.error } : {}),
          ...(payload.canvasContext && typeof payload.canvasContext === "object"
            ? { canvasContext: payload.canvasContext as AgentContextInput }
            : {}),
          ...(flowResult.success ? { flowResult: flowResult.data } : {}),
        });
      }
    }
    if (input.toolCallIds.every((toolCallId) => results.has(toolCallId))) return results;
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    // Wake immediately (<1ms) when /ack publishes the tool_status event, with a slow DB safety fallback.
    await waitForRealtimeMatch(
      (event) =>
        event.kind === "canvas_ack" &&
        event.runId === input.runId &&
        requestedToolCallIds.has(event.toolCallId),
      Math.min(SAFETY_POLL_FALLBACK_MS, remainingMs),
      input.signal,
    );
  }

  return null;
}
