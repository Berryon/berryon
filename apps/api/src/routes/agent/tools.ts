import type Anthropic from "@anthropic-ai/sdk";
import { agentToolRegistry } from "./tool-registry";

interface BuildAgentToolsOptions {
  imageModelPreference?: string;
  videoModelPreference?: string;
}

export function buildAgentTools(options?: BuildAgentToolsOptions): Anthropic.Tool[] {
  void options;
  return agentToolRegistry.map((tool) => tool.anthropicTool as Anthropic.Tool);
}
