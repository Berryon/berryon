import type { AgentToolDefinition } from "@repo/shared";
import { zodSchema } from "ai";
import type { AgentModelTool, AgentModelToolInputSchema } from "../../lib/agent-model/types";
import { agentToolDefinitions, agentV2ToolDefinitions } from "./tool-definitions";

export async function buildAgentTools(
  options: {
    includeV2CanvasTools?: boolean;
    includeWebResearch?: boolean;
    allowPaidTools?: boolean;
  } = {},
): Promise<AgentModelTool[]> {
  const definitions = options.includeV2CanvasTools
    ? [...agentToolDefinitions, ...agentV2ToolDefinitions]
    : agentToolDefinitions;
  return Promise.all(
    definitions
      .filter((tool) => options.allowPaidTools !== false || !tool.costsCredits)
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
