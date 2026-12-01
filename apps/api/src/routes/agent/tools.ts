import type { AgentToolDefinition } from "@repo/shared";
import { zodSchema } from "ai";
import type {
  AgentModelSessionRequest,
  AgentModelTool,
  AgentModelToolInputSchema,
} from "../../lib/agent-model/types";
import { agentToolDefinitions, agentV2ToolDefinitions, brandBoardTool } from "./tool-definitions";

export async function buildAgentTools(
  options: {
    boardSelected?: boolean;
    includeBrandBoard?: boolean;
    includeV2CanvasTools?: boolean;
    includeWebResearch?: boolean;
  } = {},
): Promise<AgentModelTool[]> {
  const definitions = options.includeV2CanvasTools
    ? [...agentToolDefinitions, ...agentV2ToolDefinitions]
    : agentToolDefinitions;
  return Promise.all(
    (options.includeBrandBoard ? [...definitions, brandBoardTool] : definitions)
      .filter(
        (tool) =>
          !options.boardSelected || !tool.costsCredits || tool.name === "create_brand_board",
      )
      .filter(
        (tool) => !["web_search", "web_fetch"].includes(tool.name) || options.includeWebResearch,
      )
      .map(async (tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: await buildInputSchema(tool.name, tool.inputSchema),
        parallelSafe: tool.parallelSafe,
      })),
  );
}

async function buildInputSchema(
  toolName: string,
  inputSchema: AgentToolDefinition["inputSchema"],
): Promise<AgentModelToolInputSchema> {
  const generated = await zodSchema(inputSchema).jsonSchema;
  if (!generated || typeof generated !== "object" || generated.type !== "object") {
    throw new Error(`Agent tool "${toolName}" input schema must generate an object JSON Schema`);
  }

  const { $schema: _schemaDeclaration, ...portableSchema } = generated;
  return portableSchema as AgentModelToolInputSchema;
}

// The Agent can acquire an explicitly selected Skill between model steps.
export async function switchBoardTools(
  request: AgentModelSessionRequest,
  boardSelected: boolean,
  hasFrame: boolean,
) {
  const paid = new Set(
    [...agentToolDefinitions, brandBoardTool]
      .filter((tool) => tool.costsCredits)
      .map((tool) => tool.name),
  );
  const next = await buildAgentTools({
    boardSelected,
    includeBrandBoard: boardSelected || hasFrame,
  });
  request.tools = [
    ...request.tools.filter((tool) => !paid.has(tool.name)),
    ...next.filter((tool) => paid.has(tool.name)),
  ];
  request.disableParallelToolCalls = true;
}
