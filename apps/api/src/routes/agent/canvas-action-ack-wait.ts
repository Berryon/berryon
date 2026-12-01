import type { AgentContextInput } from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentEvents } from "../../db/schema";

export interface CanvasActionAckResult {
  status: "success" | "error";
  error?: string;
  canvasContext?: AgentContextInput;
}

export async function waitForCanvasActionAcks(input: {
  runId: string;
  projectId: string;
  userId: string;
  toolCallIds: string[];
  signal?: AbortSignal;
  timeoutMs?: number;
  saveOnly?: boolean;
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
        taskId?: unknown;
        error?: unknown;
        canvasContext?: unknown;
      };
      if (
        typeof payload.toolCallId === "string" &&
        (!input.saveOnly || !payload.taskId) &&
        requestedToolCallIds.has(payload.toolCallId) &&
        (payload.status === "success" || payload.status === "error")
      ) {
        results.set(payload.toolCallId, {
          status: payload.status,
          ...(typeof payload.error === "string" ? { error: payload.error } : {}),
          ...(payload.canvasContext && typeof payload.canvasContext === "object"
            ? { canvasContext: payload.canvasContext as AgentContextInput }
            : {}),
        });
      }
    }
    if (input.toolCallIds.every((toolCallId) => results.has(toolCallId))) return results;
    await wait(100, input.signal);
  }

  return null;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    const onAbort = () => {
      clearTimeout(timer);
      finish();
    };
    const timer = setTimeout(finish, ms);
    timer.unref?.();
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
