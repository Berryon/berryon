import {
  type AgentToolDefinition,
  type AgentToolMetadata,
  agentToolMetadataSchema,
} from "@repo/shared";
import { handleCreateBrandBoard } from "./brand-board-handler";
import { handleReadCanvas } from "./canvas-harness";
import { handleInspectImage } from "./image-inspection";
import { agentToolDefinitions, agentV2ToolDefinitions, brandBoardTool } from "./tool-definitions";
import type { AgentToolHandler } from "./tool-execution";
import {
  handleArrangeShapes,
  handleCreateScript,
  handleDecomposeImage,
  handleGenerateImage,
  handleGenerateVideo,
  handleMoveShape,
  handleSelectShape,
  handleUpdateScript,
} from "./tool-handlers";
import { handleWebFetch } from "./web-fetch";
import { handleWebSearch } from "./web-search";

export { defineAgentTool } from "./tool-definitions";

export type AgentRuntimeToolDefinition = AgentToolDefinition & {
  handler?: AgentToolHandler;
};

const handlersByName: Record<string, AgentToolHandler> = {
  create_brand_board: handleCreateBrandBoard,
  web_search: handleWebSearch,
  web_fetch: handleWebFetch,
  arrange_shapes: handleArrangeShapes,
  create_script: handleCreateScript,
  generate_image: handleGenerateImage,
  decompose_image: handleDecomposeImage,
  generate_video: handleGenerateVideo,
  move_shape: handleMoveShape,
  select_shape: handleSelectShape,
  update_script: handleUpdateScript,
  read_canvas: handleReadCanvas,
  inspect_image: handleInspectImage,
};

export const agentToolRegistry: AgentRuntimeToolDefinition[] = [
  ...agentToolDefinitions,
  ...agentV2ToolDefinitions,
  brandBoardTool,
].map((definition) => ({ ...definition, handler: handlersByName[definition.name] }));

export function getAgentToolMetadata(
  tools: readonly AgentToolDefinition[] = agentToolDefinitions,
): AgentToolMetadata[] {
  return tools.map((tool) =>
    agentToolMetadataSchema.parse({
      name: tool.name,
      execution: tool.execution,
      mutatesCanvas: tool.mutatesCanvas,
      costsCredits: tool.costsCredits,
      parallelSafe: tool.parallelSafe,
      renderHint: tool.renderHint,
    }),
  );
}

export function getAgentToolDefinition(name: string): AgentRuntimeToolDefinition | undefined {
  return agentToolRegistry.find((tool) => tool.name === name);
}
