import {
  type AgentToolDefinition,
  type AgentToolMetadata,
  agentToolMetadataSchema,
} from "@repo/shared";
import { agentToolDefinitions } from "./tool-definitions";
import type { AgentToolHandler } from "./tool-execution";
import {
  handleArrangeShapes,
  handleCreateCharacter,
  handleCreateScript,
  handleDeleteShape,
  handleGenerateImage,
  handleGenerateVideo,
  handleMoveShape,
  handleSelectShape,
  handleUpdateScript,
} from "./tool-handlers";

export { defineAgentTool } from "./tool-definitions";

export type AgentRuntimeToolDefinition = AgentToolDefinition & {
  handler?: AgentToolHandler;
};

const handlersByName: Record<string, AgentToolHandler> = {
  arrange_shapes: handleArrangeShapes,
  create_character: handleCreateCharacter,
  create_script: handleCreateScript,
  delete_shape: handleDeleteShape,
  generate_image: handleGenerateImage,
  generate_video: handleGenerateVideo,
  move_shape: handleMoveShape,
  select_shape: handleSelectShape,
  update_script: handleUpdateScript,
};

export const agentToolRegistry: AgentRuntimeToolDefinition[] = agentToolDefinitions.map(
  (definition) => ({ ...definition, handler: handlersByName[definition.name] }),
);

export function getAgentToolMetadata(
  tools: readonly AgentToolDefinition[] = agentToolDefinitions,
): AgentToolMetadata[] {
  return tools.map((tool) =>
    agentToolMetadataSchema.parse({
      name: tool.name,
      execution: tool.execution,
      mutatesCanvas: tool.mutatesCanvas,
      costsCredits: tool.costsCredits,
      requiresConfirmation: tool.requiresConfirmation,
      parallelSafe: tool.parallelSafe,
      renderHint: tool.renderHint,
    }),
  );
}

export function getAgentToolDefinition(name: string): AgentRuntimeToolDefinition | undefined {
  return agentToolRegistry.find((tool) => tool.name === name);
}

export function shouldDisableParallelToolUse(
  tools: readonly { name: string }[],
  registry: readonly AgentToolDefinition[] = agentToolDefinitions,
): boolean {
  const registryByName = new Map(registry.map((tool) => [tool.name, tool]));
  return tools.some((tool) => registryByName.get(tool.name)?.parallelSafe !== true);
}
