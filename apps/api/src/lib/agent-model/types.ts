import type { AgentSkillDefinition } from "@repo/shared";
export interface AgentModelIdentity {
  provider: string;
  protocol: string;
  model: string;
}

export interface AgentSystemBlock {
  text: string;
  cacheHint?: "ephemeral";
}

export type AgentModelContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; url: string };

export interface AgentTextMessage {
  role: "user" | "assistant";
  content: string | AgentModelContentBlock[];
}

export interface AgentModelToolInputSchema extends Record<string, unknown> {
  type: "object";
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface AgentModelToolSpec {
  name: string;
  description: string;
  inputSchema: AgentModelToolInputSchema;
}

export interface AgentModelTool extends AgentModelToolSpec {
  parallelSafe: boolean;
}

export interface AgentModelSessionRequest {
  deliverableLedger?: import("../../routes/agent/deliverables/progress").PackProgress[];
  selectedSkill?: AgentSkillDefinition;
  system: AgentSystemBlock[];
  initialMessages: AgentTextMessage[];
  tools: AgentModelToolSpec[];
  maxOutputTokens: number;
  disableParallelToolCalls: boolean;
  requiredToolName?: string;
  responseLanguage?: import("../../routes/agent/response-language").AgentResponseLanguage;
}

export interface AgentModelToolResult {
  toolCallId: string;
  content: string;
  isError: boolean;
}

export interface AgentModelToolCall {
  toolCallId: string;
  name: string;
  input: unknown;
}

export type AgentModelFinishReason = "stop" | "tool_calls" | "max_tokens" | "other";

export interface AgentModelUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  /** Prompt tokens the provider billed at the uncached rate. */
  cacheMissInputTokens?: number;
  reasoningTokens?: number;
  /** Calls the provider ran server-side, such as DeepSeek search and fetch. */
  serverToolUse?: { toolSearch?: number; toolFetch?: number };
  /** When the call finished (ISO), so billing prices it at the rates in force then. */
  calledAt?: string;
}

export interface AgentModelCompletion {
  finishReason: AgentModelFinishReason;
  providerFinishReason?: string;
  toolCalls: AgentModelToolCall[];
  usage: AgentModelUsage | null;
  requestHash: string;
  timing: {
    firstChunkMs: number | null;
    totalMs: number;
  };
}

export interface AgentModelTurn extends AsyncIterable<{ type: "text_delta"; text: string }> {
  final: () => Promise<AgentModelCompletion>;
}

export interface AgentModelSession {
  streamTurn: (input: {
    toolResults?: AgentModelToolResult[];
    userMessage?: string;
    userMessages?: AgentTextMessage[];
    signal?: AbortSignal;
  }) => AgentModelTurn;
}

export interface AgentModelAdapter {
  identity: AgentModelIdentity;
  createSession: (request: AgentModelSessionRequest) => AgentModelSession;
}
