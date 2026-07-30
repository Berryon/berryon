import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  agentToolRegistry,
  defineAgentTool,
  getAgentToolMetadata,
  shouldDisableParallelToolUse,
} from "./tool-registry";
import { buildAgentTools } from "./tools";

const validDefinition = {
  name: "generate_image",
  inputSchema: z.object({ prompt: z.string() }),
  resultSchema: z.object({ taskId: z.string() }),
  anthropicTool: {
    name: "generate_image",
    description: "Generate an AI image and place it on the canvas.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        prompt: { type: "string" },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
  execution: "server" as const,
  mutatesCanvas: true,
  costsCredits: true,
  requiresConfirmation: false,
  parallelSafe: false,
  renderHint: {
    labelKey: "canvas.agent.tools.generateImage",
    icon: "image",
    resultCard: "media" as const,
  },
};

describe("agent tool registry contract", () => {
  it("defines validated tool definitions with matching Anthropic tool names", () => {
    const tool = defineAgentTool(validDefinition);

    expect(tool.name).toBe("generate_image");
    expect(tool.anthropicTool.name).toBe(tool.name);
  });

  it("rejects definitions whose registry and Anthropic names diverge", () => {
    expect(() =>
      defineAgentTool({
        ...validDefinition,
        anthropicTool: { ...validDefinition.anthropicTool, name: "generate_video" },
      }),
    ).toThrow(/Anthropic tool name/);
  });

  it("projects runtime definitions into serializable metadata for UI consumers", () => {
    const metadata = getAgentToolMetadata([defineAgentTool(validDefinition)]);

    expect(metadata).toEqual([
      {
        name: "generate_image",
        execution: "server",
        mutatesCanvas: true,
        costsCredits: true,
        requiresConfirmation: false,
        parallelSafe: false,
        renderHint: {
          labelKey: "canvas.agent.tools.generateImage",
          icon: "image",
          resultCard: "media",
        },
      },
    ]);
    expect(metadata[0]).not.toHaveProperty("inputSchema");
    expect(metadata[0]).not.toHaveProperty("anthropicTool");
  });

  it("registers the current agent tools in a stable order", () => {
    const expectedNames = [
      "generate_image",
      "generate_video",
      "create_character",
      "create_script",
      "update_script",
      "move_shape",
      "delete_shape",
      "select_shape",
      "arrange_shapes",
    ];

    expect(agentToolRegistry.map((tool) => tool.name)).toEqual(expectedNames);
    expect(buildAgentTools().map((tool) => tool.name)).toEqual(expectedNames);
  });

  it("does not expose runtime confirmation gates in the current product flow", () => {
    expect(agentToolRegistry.map((tool) => [tool.name, tool.requiresConfirmation])).toEqual(
      agentToolRegistry.map((tool) => [tool.name, false]),
    );
  });

  it("derives default Anthropic tools from the registry definitions", () => {
    expect(buildAgentTools()).toEqual(agentToolRegistry.map((tool) => tool.anthropicTool));
  });

  it("keeps Anthropic tool schemas stable when model preferences change", () => {
    const defaultTools = buildAgentTools();
    const preferredTools = buildAgentTools({
      imageModelPreference: "nano-banana-2",
      videoModelPreference: "seedance-2.0",
    });

    expect(preferredTools).toEqual(defaultTools);
    expect(JSON.stringify(preferredTools)).toBe(JSON.stringify(defaultTools));
    expect(preferredTools.map((tool) => tool.description).join("\n")).not.toContain("User prefers");
  });

  it("exposes a stable optional modelId on generation tools without request enums", () => {
    for (const toolName of ["generate_image", "generate_video"]) {
      const tool = buildAgentTools().find((candidate) => candidate.name === toolName);
      const schema = tool?.input_schema as {
        properties?: Record<string, Record<string, unknown>>;
        required?: string[];
      };

      expect(schema.properties?.modelId).toMatchObject({ type: "string" });
      expect(schema.properties?.modelId).not.toHaveProperty("enum");
      expect(schema.required).not.toContain("modelId");
    }
  });

  it("disables Anthropic parallel tool use when available tools include side effects", () => {
    const sideEffectTool = defineAgentTool(validDefinition);
    const readOnlyTool = defineAgentTool({
      ...validDefinition,
      name: "inspect_canvas",
      anthropicTool: { ...validDefinition.anthropicTool, name: "inspect_canvas" },
      execution: "server" as const,
      mutatesCanvas: false,
      costsCredits: false,
      parallelSafe: true,
    });

    expect(
      shouldDisableParallelToolUse(
        [sideEffectTool.anthropicTool, readOnlyTool.anthropicTool],
        [sideEffectTool, readOnlyTool],
      ),
    ).toBe(true);
    expect(shouldDisableParallelToolUse([readOnlyTool.anthropicTool], [readOnlyTool])).toBe(false);
    expect(
      shouldDisableParallelToolUse([{ ...readOnlyTool.anthropicTool, name: "unknown" }], []),
    ).toBe(true);
  });

  it("registers executable handlers for every current tool", () => {
    for (const tool of agentToolRegistry) {
      expect(tool.handler, `${tool.name} handler`).toEqual(expect.any(Function));
    }
  });

  it("dispatches execution through registry handlers", () => {
    const source = readFileSync(resolve(import.meta.dirname, "emit-action.ts"), "utf8");

    expect(source).not.toContain("switch (tool.name)");
    expect(source).toContain(".handler");
  });
});
