import { zodSchema } from "ai";
import type { AgentModelTool, AgentModelToolInputSchema } from "../../lib/agent-model/types";
import { agentToolDefinitions } from "./tool-definitions";

interface BuildAgentToolsOptions {
  imageModelPreference?: string;
  videoModelPreference?: string;
}

export async function buildAgentTools(options?: BuildAgentToolsOptions): Promise<AgentModelTool[]> {
  void options;
  return Promise.all(
    agentToolDefinitions.map(async (tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: await buildInputSchema(tool.name, tool.inputSchema),
      parallelSafe: tool.parallelSafe,
    })),
  );
}

async function buildInputSchema(
  toolName: string,
  inputSchema: (typeof agentToolDefinitions)[number]["inputSchema"],
): Promise<AgentModelToolInputSchema> {
  const generated = await zodSchema(inputSchema).jsonSchema;
  if (!generated || typeof generated !== "object" || generated.type !== "object") {
    throw new Error(`Agent tool "${toolName}" input schema must generate an object JSON Schema`);
  }

  const { $schema: _schemaDeclaration, ...portableSchema } = generated;
  return portableSchema as AgentModelToolInputSchema;
}
