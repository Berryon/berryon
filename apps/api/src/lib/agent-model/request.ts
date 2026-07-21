import type {
  AgentModelSessionRequest,
  AgentModelTool,
  AgentSystemBlock,
  AgentTextMessage,
} from "./types";

export const AGENT_MODEL_MAX_OUTPUT_TOKENS = 8192;

interface BuildAgentModelSessionRequestInput {
  system: AgentSystemBlock[];
  initialMessages: AgentTextMessage[];
  tools: AgentModelTool[];
}

export function buildAgentModelSessionRequest(
  input: BuildAgentModelSessionRequestInput,
): AgentModelSessionRequest {
  return {
    system: input.system,
    initialMessages: input.initialMessages,
    tools: input.tools.map(({ parallelSafe: _parallelSafe, ...tool }) => tool),
    maxOutputTokens: AGENT_MODEL_MAX_OUTPUT_TOKENS,
    disableParallelToolCalls: input.tools.some((tool) => !tool.parallelSafe),
  };
}
