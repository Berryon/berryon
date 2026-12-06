import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { agentToolDefinitions, agentV2ToolDefinitions } from "./tool-definitions";
import { agentToolRegistry, defineAgentTool, getAgentToolMetadata } from "./tool-registry";
import { buildAgentTools } from "./tools";

vi.mock("../../db", () => ({ db: {} }));

const validDefinition = {
  name: "generate_image",
  description: "Generate an AI image and place it on the canvas.",
  inputSchema: z.object({ prompt: z.string().describe("Image prompt") }),
  execution: "server" as const,
  mutatesCanvas: true,
  costsCredits: true,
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
      "decompose_image",
      "inspect_image",
      "generate_video",
      "create_script",
      "update_script",
      "move_shape",
      "select_shape",
      "arrange_shapes",
      "save_reference_card",
      "fs_list",
      "fs_read",
      "fs_grep",
    ];

    expect(agentToolRegistry.map((tool) => tool.name)).toEqual([
      "web_search",
      "web_fetch",
      ...expectedNames,
      "read_canvas",
    ]);
    expect(agentToolDefinitions.map((tool) => tool.name)).toEqual([
      "web_search",
      "web_fetch",
      ...expectedNames,
    ]);
    expect((await buildAgentTools()).map((tool) => tool.name)).toEqual(expectedNames);
    expect(agentV2ToolDefinitions.map((tool) => tool.name)).toEqual(["read_canvas"]);
    expect(
      (await buildAgentTools({ includeV2CanvasTools: true })).map((tool) => tool.name),
    ).toEqual([...expectedNames, "read_canvas"]);
    expect((await buildAgentTools({ includeWebResearch: true })).map((tool) => tool.name)).toEqual([
      "web_search",
      "web_fetch",
      ...expectedNames,
    ]);
  });

  it("derives deterministic provider-neutral tool schemas from every Zod input", async () => {
    const first = await buildAgentTools({ includeWebResearch: true });
    const second = await buildAgentTools({ includeWebResearch: true });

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

  it("preserves every model-facing field constraint and description", async () => {
    const tools = new Map((await buildAgentTools()).map((tool) => [tool.name, tool]));
    const image = tools.get("generate_image")?.inputSchema;
    const video = tools.get("generate_video")?.inputSchema;
    for (const name of ["generate_image", "generate_video"]) {
      expect(tools.get(name)?.description).toContain(
        "exact catalog IDs or current canvas image shape IDs",
      );
    }
    const script = tools.get("create_script")?.inputSchema;
    const arrangeTool = tools.get("arrange_shapes");
    const arrange = arrangeTool?.inputSchema;

    expect(image).toMatchObject({
      required: ["prompt", "visibleCopy"],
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
      required: ["prompt", "visibleCopy"],
      properties: {
        aspectRatio: { enum: expect.any(Array), description: expect.any(String) },
        duration: { type: "integer", exclusiveMinimum: 0, description: expect.any(String) },
      },
    });
    expect(
      agentToolDefinitions
        .find((definition) => definition.name === "generate_image")
        ?.inputSchema.safeParse({ prompt: "A seaside", aspectRatio: "landscape" }),
    ).toEqual(
      expect.objectContaining({
        success: false,
      }),
    );
    const imagePrompt = image?.properties?.prompt as { description?: string } | undefined;
    expect(imagePrompt?.description).toContain("exact deliverable");
    expect(imagePrompt?.description).toContain("observable category cues");
    expect(imagePrompt?.description).toContain("visible structural evidence");
    expect(imagePrompt?.description).toContain("critical invariants");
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
            w: { description: expect.any(String) },
            h: { description: expect.any(String) },
          },
        },
      },
    });
    expect(arrangeTool?.description).toContain("artifactIntent");
    expect(arrangeTool?.description).toContain("exact reading order");
    expect(arrangeTool?.description).toContain("Omit w and h");
    expect(arrangeTool?.description).toContain("compact, centered reading group");
    expect(arrangeTool?.description).toContain(
      "fitting script, text, and note cards to their current content",
    );
  });

  it("rejects no-op script updates and duplicate arrange targets", () => {
    const updateScript = agentToolDefinitions.find(
      (definition) => definition.name === "update_script",
    );
    const arrangeShapes = agentToolDefinitions.find(
      (definition) => definition.name === "arrange_shapes",
    );

    expect(
      updateScript?.inputSchema.safeParse({ shapeId: "shape:script", mode: "append" }).success,
    ).toBe(false);
    expect(
      arrangeShapes?.inputSchema.safeParse({
        layout: "free",
        positions: [
          { shapeId: "shape:image", x: 0, y: 0 },
          { shapeId: "shape:image", x: 100, y: 0 },
        ],
      }).success,
    ).toBe(false);
  });

  it("accepts absolute or relative move destinations, but not both", () => {
    const moveShape = agentToolDefinitions.find((definition) => definition.name === "move_shape");

    expect(moveShape?.inputSchema.safeParse({ shapeId: "shape:note", x: 10, y: 20 }).success).toBe(
      true,
    );
    expect(
      moveShape?.inputSchema.safeParse({
        shapeId: "shape:note",
        relative: {
          referenceShapeIds: ["shape:product", "shape:packaging"],
          side: "above",
          align: "center",
          gap: 80,
        },
      }).success,
    ).toBe(true);
    expect(
      moveShape?.inputSchema.safeParse({
        shapeId: "shape:note",
        x: 10,
        y: 20,
        relative: {
          referenceShapeIds: ["shape:product"],
          side: "above",
          align: "center",
          gap: 80,
        },
      }).success,
    ).toBe(false);
    expect(
      moveShape?.inputSchema.safeParse({
        shapeId: "shape:note",
        relative: {
          referenceShapeIds: ["note"],
          side: "above",
          align: "center",
          gap: 80,
        },
      }).success,
    ).toBe(false);
  });

  it("registers saving a reference card as a free sequential server action", () => {
    expect(agentToolRegistry.find((tool) => tool.name === "save_reference_card")).toMatchObject({
      execution: "server",
      costsCredits: false,
      parallelSafe: false,
      mutatesCanvas: false,
    });
  });

  it.each([
    ["save_reference_card", "canvas.agent.tools.saveReferenceCard"],
    ["fs_list", "canvas.agent.tools.listProjectFiles"],
    ["fs_read", "canvas.agent.tools.readProjectFile"],
    ["fs_grep", "canvas.agent.tools.searchProjectFiles"],
  ])("labels %s with its own key instead of the canvas one", (name, labelKey) => {
    expect(agentToolRegistry.find((tool) => tool.name === name)?.renderHint).toMatchObject({
      labelKey,
    });
  });

  it.each(["fs_list", "fs_read", "fs_grep"])("makes %s a free, parallel-safe read", (name) => {
    expect(agentToolRegistry.find((tool) => tool.name === name)).toMatchObject({
      execution: "server",
      costsCredits: false,
      parallelSafe: true,
      mutatesCanvas: false,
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
