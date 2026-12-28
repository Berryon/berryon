import type { AgentToolDefinition } from "@repo/shared";
import { zodSchema } from "ai";
import type { AgentModelTool, AgentModelToolInputSchema } from "../../lib/agent-model/types";
import { flowToolDefinitions } from "./flow-tools";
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
  return toModelTools(
    definitions
      .filter((tool) => options.allowPaidTools !== false || !tool.costsCredits)
      .filter(
        (tool) => !["web_search", "web_fetch"].includes(tool.name) || options.includeWebResearch,
      ),
  );
}

export function buildFlowAgentTools(): Promise<AgentModelTool[]> {
  return toModelTools(flowToolDefinitions);
}

function toModelTools(definitions: readonly AgentToolDefinition[]): Promise<AgentModelTool[]> {
  return Promise.all(
    definitions.map(async (tool) => ({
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
