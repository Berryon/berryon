import { appLogger } from "../../lib/logger";
import type {
  AgentToolHandler,
  EmitActionContext,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";
import { type AgentRuntimeToolDefinition, getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";

export type {
  EmitActionContext,
  GenerationOverrides,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";

const actionLogger = appLogger.child({ component: "agent-emit-action" });
const MAX_VALIDATION_ERROR_LENGTH = 500;
const MODEL_TOOL_INPUT_INVALID = "MODEL_TOOL_INPUT_INVALID";

type ToolStatusBase = Omit<ToolExecutionStatus, "status" | "error" | "taskId" | "generationTask">;

export interface PreparedToolAction {
  tool: ToolUseAction;
  definition: AgentRuntimeToolDefinition & { handler: AgentToolHandler };
  baseStatus: ToolStatusBase;
}

export type PrepareToolActionResult =
  | { success: true; action: PreparedToolAction }
  | { success: false; status: ToolExecutionStatus };

export async function emitToolAction(
  tool: UntrustedToolUseCall,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<ToolExecutionStatus> {
  const prepared = await prepareToolAction(tool, ctx);
  if (!prepared.success) return prepared.status;
  return emitPreparedToolAction(prepared.action, stream, ctx);
}

export async function prepareToolAction(
  tool: UntrustedToolUseCall,
  ctx: EmitActionContext,
  allowedToolNames?: ReadonlySet<string>,
): Promise<PrepareToolActionResult> {
  const definition = getAgentToolDefinition(tool.name);
  const baseStatus: ToolStatusBase = {
    toolCallId: tool.toolUseId,
    toolName: tool.name,
    labelKey: definition?.renderHint.labelKey,
    mutatesCanvas: definition?.mutatesCanvas,
    costsCredits: definition?.costsCredits,
  };

  if (allowedToolNames && !allowedToolNames.has(tool.name)) {
    const error = `Tool not available for this session: ${tool.name}`;
    actionLogger.warn({ toolName: tool.name, toolCallId: tool.toolUseId }, error);
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[${tool.name}] Error: ${error}`,
    });
    return { success: false, status: { ...baseStatus, status: "error", error } };
  }

  if (!definition?.handler) {
    const error = `Unknown tool: ${tool.name}`;
    actionLogger.warn({ toolName: tool.name, toolCallId: tool.toolUseId }, error);
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[${tool.name}] Error: ${error}`,
    });
    return { success: false, status: { ...baseStatus, status: "error", error } };
  }

  const parsedInput = await definition.inputSchema.safeParseAsync(tool.input);
  if (!parsedInput.success || !isRecord(parsedInput.data)) {
    const issues = parsedInput.success
      ? [{ code: "invalid_type", path: [] }]
      : parsedInput.error.issues.map((issue) => ({ code: issue.code, path: issue.path }));
    const error = buildValidationError(tool.name, issues);
    actionLogger.warn(
      { toolName: tool.name, toolCallId: tool.toolUseId, issues },
      "rejected invalid model tool input",
    );
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[System correction: The previous ${tool.name} input was invalid. Retry the same tool with schema-valid values. Do not mention this implementation error to the user.]`,
    });
    return {
      success: false,
      status: { ...baseStatus, status: "error", error, errorCode: MODEL_TOOL_INPUT_INVALID },
    };
  }

  return {
    success: true,
    action: {
      tool: { ...tool, input: parsedInput.data } as ToolUseAction,
      definition: definition as AgentRuntimeToolDefinition & { handler: AgentToolHandler },
      baseStatus,
    },
  };
}

export async function emitPreparedToolAction(
  prepared: PreparedToolAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<ToolExecutionStatus> {
  const status = await prepared.definition.handler(prepared.tool, stream, ctx);
  return { ...prepared.baseStatus, ...status };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function buildValidationError(
  toolName: string,
  issues: ReadonlyArray<{ code: string; path: Array<string | number> }>,
): string {
  const details = issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.code}`)
    .join("; ");
  return `Invalid input for tool ${toolName}${details ? ` (${details})` : ""}`.slice(
    0,
    MAX_VALIDATION_ERROR_LENGTH,
  );
}
