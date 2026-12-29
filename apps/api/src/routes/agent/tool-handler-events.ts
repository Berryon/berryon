import { flowProposalSchema } from "@repo/shared";
import type { AgentToolHandler, SSEStream } from "./tool-execution";

export async function emitCanvasAction(
  stream: SSEStream,
  action: Record<string, unknown>,
  ctx: Parameters<AgentToolHandler>[2],
  tool: Parameters<AgentToolHandler>[0],
): Promise<void> {
  await ctx.beforeCanvasActionDispatch?.(tool);
  if (
    (action._type === "request_flow_run" || action._type === "request_film_audio") &&
    ctx.flowGraph?.recordProposal
  ) {
    const { runId, projectId } = ctx;
    const payload = flowProposalSchema.parse({
      ...action,
      runId,
      projectId,
      toolCallId: tool.toolUseId,
    });
    await ctx.flowGraph.recordProposal(payload);
  }
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      ...action,
      runId: ctx.runId,
      projectId: ctx.projectId,
      toolCallId: tool.toolUseId,
    }),
  });
}

export async function emitActionStatus(
  stream: SSEStream,
  type: string,
  label: string,
  status: "pending" | "dispatched" | "success" | "error",
  options?: {
    error?: string;
    errorCode?: string;
    errorDetails?: Record<string, unknown>;
    taskId?: string;
  },
): Promise<void> {
  await stream.writeSSE({
    event: "action_status",
    data: JSON.stringify({ type, label, status, ...options }),
  });
}
