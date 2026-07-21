import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { agentToolDefinitions } from "./tool-definitions";
import {
  agentToolRegistry,
  defineAgentTool,
  getAgentToolMetadata,
  shouldDisableParallelToolUse,
} from "./tool-registry";
import { buildAgentTools } from "./tools";

const validDefinition = {
  name: "generate_image",
  description: "Generate an AI image and place it on the canvas.",
  inputSchema: z.object({ prompt: z.string().describe("Image prompt") }),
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
  it("defines provider-neutral validated tool definitions", () => {
    const tool = defineAgentTool(validDefinition);

    expect(tool.name).toBe("generate_image");
    expect(tool.description).toContain("Generate an AI image");
    expect(tool).not.toHaveProperty("anthropicTool");
    expect(tool).not.toHaveProperty("resultSchema");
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
    expect(metadata[0]).not.toHaveProperty("description");
  });

  it("registers the current agent tools in a stable order", async () => {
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
    expect(agentToolDefinitions.map((tool) => tool.name)).toEqual(expectedNames);
    expect((await buildAgentTools()).map((tool) => tool.name)).toEqual(expectedNames);
  });

  it("does not expose runtime confirmation gates in the current product flow", () => {
    expect(agentToolRegistry.map((tool) => [tool.name, tool.requiresConfirmation])).toEqual(
      agentToolRegistry.map((tool) => [tool.name, false]),
    );
  });

  it("derives deterministic provider-neutral tool schemas from every Zod input", async () => {
    const first = await buildAgentTools();
    const second = await buildAgentTools();

    expect(second).toEqual(first);
    expect(first).toHaveLength(agentToolDefinitions.length);
    for (const [index, tool] of first.entries()) {
      expect(tool.name).toBe(agentToolDefinitions[index].name);
      expect(tool.description).toBe(agentToolDefinitions[index].description);
      expect(tool.parallelSafe).toBe(agentToolDefinitions[index].parallelSafe);
      expect(tool.inputSchema).toMatchObject({
        type: "object",
        additionalProperties: false,
      });
      expect(tool.inputSchema).not.toHaveProperty("$schema");
    }
  });

  it("keeps model tool schemas stable when generation preferences change", async () => {
    const defaultTools = await buildAgentTools();
    const preferredTools = await buildAgentTools({
      imageModelPreference: "nano-banana-2",
      videoModelPreference: "seedance-2.0",
    });

    expect(preferredTools).toEqual(defaultTools);
    expect(JSON.stringify(preferredTools)).toBe(JSON.stringify(defaultTools));
    expect(preferredTools.map((tool) => tool.description).join("\n")).not.toContain("User prefers");
  });

  it("exposes a stable optional modelId on generation tools without request enums", async () => {
    const tools = await buildAgentTools();
    for (const toolName of ["generate_image", "generate_video"]) {
      const tool = tools.find((candidate) => candidate.name === toolName);
      const schema = tool?.inputSchema as {
        properties?: Record<string, Record<string, unknown>>;
        required?: string[];
      };

      expect(schema.properties?.modelId).toMatchObject({ type: "string" });
      expect(schema.properties?.modelId).not.toHaveProperty("enum");
      expect(schema.required).not.toContain("modelId");
    }
  });

  it("disables parallel tool use when available tools include side effects", () => {
    const sideEffectTool = defineAgentTool(validDefinition);
    const readOnlyTool = defineAgentTool({
      ...validDefinition,
      name: "inspect_canvas",
      execution: "server" as const,
      mutatesCanvas: false,
      costsCredits: false,
      parallelSafe: true,
    });

    expect(
      shouldDisableParallelToolUse([sideEffectTool, readOnlyTool], [sideEffectTool, readOnlyTool]),
    ).toBe(true);
    expect(shouldDisableParallelToolUse([readOnlyTool], [readOnlyTool])).toBe(false);
    expect(shouldDisableParallelToolUse([{ name: "unknown" }], [])).toBe(true);
  });

  it("preserves every model-facing field constraint and description", async () => {
    const tools = new Map((await buildAgentTools()).map((tool) => [tool.name, tool]));
    const image = tools.get("generate_image")?.inputSchema;
    const video = tools.get("generate_video")?.inputSchema;
    const character = tools.get("create_character")?.inputSchema;
    const script = tools.get("create_script")?.inputSchema;
    const arrange = tools.get("arrange_shapes")?.inputSchema;

    expect(image).toMatchObject({
      required: ["prompt", "aspectRatio"],
      properties: {
        prompt: { type: "string", description: expect.any(String) },
        aspectRatio: { type: "string", enum: expect.any(Array), description: expect.any(String) },
        numberOfImages: {
          type: "integer",
          minimum: 1,
          maximum: 4,
          description: expect.any(String),
        },
      },
    });
    expect(video).toMatchObject({
      required: ["prompt", "aspectRatio", "duration"],
      properties: {
        aspectRatio: { enum: expect.any(Array), description: expect.any(String) },
        duration: { type: "integer", exclusiveMinimum: 0, description: expect.any(String) },
      },
    });
    expect(character?.required).toEqual(["name", "imagePrompt", "aspectRatio"]);
    expect(character?.properties).toMatchObject({
      description: { type: "string", description: expect.any(String) },
      tags: { type: "array", description: expect.any(String) },
    });
    expect(script?.properties).toMatchObject({
      position: {
        type: "object",
        additionalProperties: false,
        required: ["x", "y"],
        properties: {
          x: { description: expect.any(String) },
          y: { description: expect.any(String) },
        },
      },
    });
    expect(arrange?.properties).toMatchObject({
      layout: { enum: ["grid", "row", "column", "free"], description: expect.any(String) },
      positions: {
        description: expect.any(String),
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            shapeId: { description: expect.any(String) },
            x: { description: expect.any(String) },
            y: { description: expect.any(String) },
          },
        },
      },
    });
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
