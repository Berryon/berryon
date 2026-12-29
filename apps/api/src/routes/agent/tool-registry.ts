import {
  type AgentToolDefinition,
  type AgentToolMetadata,
  agentToolMetadataSchema,
} from "@repo/shared";
import { handleReadCanvas } from "./canvas-harness";
import {
  flowToolDefinitions,
  handleEditFilm,
  handleEditFlow,
  handleEditMedia,
  handleInspectMedia,
  handleListModels,
  handleReadFlow,
  handleRequestFilmAudio,
  handleRunNodes,
} from "./flow-tools";
import { handleInspectImage } from "./image-inspection";
import { handleProjectFile } from "./project-file-store";
import { handleSaveReferenceCard } from "./reference-cards";
import { agentToolDefinitions, agentV2ToolDefinitions } from "./tool-definitions";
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
  save_reference_card: handleSaveReferenceCard,
  fs_list: handleProjectFile,
  fs_read: handleProjectFile,
  fs_grep: handleProjectFile,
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
  read_flow: handleReadFlow,
  inspect_media: handleInspectMedia,
  list_models: handleListModels,
  edit_film: handleEditFilm,
  request_film_audio: handleRequestFilmAudio,
  edit_flow: handleEditFlow,
  edit_media: handleEditMedia,
  run_nodes: handleRunNodes,
};

function toRuntimeDefinition(definition: AgentToolDefinition): AgentRuntimeToolDefinition {
  const runtime = { ...definition, handler: handlersByName[definition.name] };
  const description = Object.getOwnPropertyDescriptor(definition, "description");
  if (description?.get) {
    Object.defineProperty(runtime, "description", {
      enumerable: true,
      configurable: true,
      get: description.get,
    });
  }
  return runtime;
}

export const agentToolRegistry: AgentRuntimeToolDefinition[] = [
  ...agentToolDefinitions,
  ...agentV2ToolDefinitions,
  ...flowToolDefinitions,
].map(toRuntimeDefinition);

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
