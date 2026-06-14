import { appLogger } from "../../lib/logger";
import type { EmitActionContext, SSEStream, ToolExecutionStatus } from "./tool-execution";
import { getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction } from "./tool-result";

export type {
  EmitActionContext,
  GenerationOverrides,
  SSEStream,
  ToolConfirmationRequest,
  ToolExecutionStatus,
} from "./tool-execution";

const actionLogger = appLogger.child({ component: "agent-emit-action" });

export async function emitToolAction(
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<ToolExecutionStatus> {
  const definition = getAgentToolDefinition(tool.name);
  const baseStatus = {
    toolCallId: tool.toolUseId,
    toolName: tool.name,
    labelKey: definition?.renderHint.labelKey,
    mutatesCanvas: definition?.mutatesCanvas,
    costsCredits: definition?.costsCredits,
    requiresConfirmation: definition?.requiresConfirmation,
  };

  if (!definition?.handler) {
    const error = `Unknown tool: ${tool.name}`;
    actionLogger.warn({ toolName: tool.name, toolCallId: tool.toolUseId }, error);
    return { ...baseStatus, status: "error", error };
  }

  const status = await definition.handler(tool, stream, ctx);
  return { ...baseStatus, ...status };
}
