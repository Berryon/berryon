import type Anthropic from "@anthropic-ai/sdk";
import type { AgentModelToolSpec } from "./types";

export function toAnthropicTools(tools: AgentModelToolSpec[]): Anthropic.Tool[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    strict: true,
    input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
  }));
}
