import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type PricingTariffSnapshot, setActivePricingTariffs } from "@repo/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { resetPricingTariffsLoaderForTests } from "../../lib/pricing-tariffs-loader";
import { agentToolDefinitions, agentV2ToolDefinitions } from "./tool-definitions";
import type { EmitActionContext } from "./tool-execution";
import { handleGenerateVideo } from "./tool-handlers";
import { agentToolRegistry, defineAgentTool, getAgentToolMetadata } from "./tool-registry";
import { buildAgentTools } from "./tools";

const mockSubmitGenerationTask = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

afterEach(() => resetPricingTariffsLoaderForTests());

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
      "read_flow",
      "inspect_media",
      "list_models",
      "edit_flow",
      "run_nodes",
      "edit_media",
      "edit_film",
      "request_film_audio",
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

const videoCatalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
  id: "catalog-seedance-3.0",
  name: "Seedance 3.0",
  adapter: "apimart-seedance-text-v1",
  upstreamModel: "seedance-3.0",
  durations: [4, 8],
  defaultDuration: 8,
  aspectRatios: ["9:16"],
  defaultResolution: "720p",
  rates: { "480p": 100_000, "720p": 200_000 },
};
const videoCatalogId = videoCatalogModel.id;
const videoCatalogSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000004-20261219T130000Z-catalog1",
  updatedAt: "2026-12-19T13:00:00Z",
  markupRate: 0.25,
  profiles: {},
  videoModels: [videoCatalogModel],
};

function videoHandlerContext(): EmitActionContext {
  return {
    userId: "user-1",
    projectId: "00000000-0000-4000-8000-000000000001",
    runId: "00000000-0000-4000-8000-000000000002",
    aiService: {} as EmitActionContext["aiService"],
    toolResultTexts: [],
  };
}

function submittedRequest(callIndex = 0): Record<string, unknown> {
  const input = mockSubmitGenerationTask.mock.calls[callIndex]?.[0] as
    | { request: Record<string, unknown> }
    | undefined;
  return input?.request ?? {};
}

describe("dynamic catalog video Agent tool", () => {
  it("exposes resolution and audio in the schema and hot-refreshes descriptions", async () => {
    setActivePricingTariffs(videoCatalogSnapshot);
    const videoDefinition = agentToolDefinitions.find((tool) => tool.name === "generate_video");
    const videoRegistryTool = agentToolRegistry.find((tool) => tool.name === "generate_video");
    const builtVideoTool = (await buildAgentTools()).find((tool) => tool.name === "generate_video");

    expect(builtVideoTool?.description).toContain(videoCatalogId);
    expect(videoDefinition?.description).toContain(videoCatalogId);
    expect(videoRegistryTool?.description).toContain(videoCatalogId);
    expect(videoDefinition?.description).toContain("aspect ratios 9:16");
    expect(videoDefinition?.description).toContain("resolutions 480p, 720p");
    expect(videoDefinition?.description).toContain("native audio toggle");

    const schema = builtVideoTool?.inputSchema as {
      properties?: Record<string, Record<string, unknown>>;
      required?: string[];
    };
    expect(schema.required).toEqual(["prompt", "visibleCopy"]);
    expect(schema.properties?.resolution).toMatchObject({
      enum: expect.arrayContaining(["480p", "720p", "1080p"]),
      description: expect.any(String),
    });
    expect(schema.properties?.audio).toMatchObject({
      type: "boolean",
      description: expect.any(String),
    });
    expect(schema.required).not.toContain("resolution");
    expect(schema.required).not.toContain("audio");
    expect(
      videoDefinition?.inputSchema.safeParse({
        prompt: "A vertical product video",
        aspectRatio: "9:16",
        resolution: "720p",
        audio: false,
      }).success,
    ).toBe(true);
    expect(
      videoDefinition?.inputSchema.safeParse({ prompt: "Valid", resolution: "4k" }).success,
    ).toBe(true);
    expect(
      videoDefinition?.inputSchema.safeParse({ prompt: "Invalid", resolution: "8k" }).success,
    ).toBe(false);
    expect(
      videoDefinition?.inputSchema.safeParse({ prompt: "Invalid", audio: "yes" }).success,
    ).toBe(false);
    expect(
      videoDefinition?.inputSchema.safeParse({ prompt: "Invalid", aspectRatio: "landscape" })
        .success,
    ).toBe(false);

    setActivePricingTariffs({ ...videoCatalogSnapshot, videoModels: [] });
    expect(builtVideoTool?.description).toBeDefined();
    expect(
      (await buildAgentTools()).find((tool) => tool.name === "generate_video")?.description,
    ).not.toContain(videoCatalogId);
    expect(
      agentToolDefinitions.find((tool) => tool.name === "generate_video")?.description,
    ).not.toContain(videoCatalogId);
    expect(
      agentToolRegistry.find((tool) => tool.name === "generate_video")?.description,
    ).not.toContain(videoCatalogId);
  });

  it("uses model defaults and forwards explicit options to the real handler submission", async () => {
    setActivePricingTariffs(videoCatalogSnapshot);
    mockSubmitGenerationTask.mockReset().mockResolvedValue({ id: "task-video", status: "queued" });
    const stream = { writeSSE: vi.fn(async () => {}) };

    await expect(
      handleGenerateVideo(
        {
          toolUseId: "call-default",
          name: "generate_video",
          input: { prompt: "A vertical product video", modelId: videoCatalogId },
        },
        stream,
        videoHandlerContext(),
      ),
    ).resolves.toMatchObject({ status: "pending", taskId: "task-video" });
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    expect(submittedRequest()).toMatchObject({
      model: videoCatalogId,
      aspectRatio: "9:16",
      duration: 8,
      prompt: "A vertical product video",
    });
    expect(submittedRequest()).not.toHaveProperty("resolution");
    expect(submittedRequest()).not.toHaveProperty("audio");

    mockSubmitGenerationTask.mockClear();
    await expect(
      handleGenerateVideo(
        {
          toolUseId: "call-explicit",
          name: "generate_video",
          input: {
            prompt: "An explicit vertical product video",
            modelId: videoCatalogId,
            aspectRatio: "9:16",
            duration: 4,
            resolution: "720p",
            audio: false,
          },
        },
        stream,
        videoHandlerContext(),
      ),
    ).resolves.toMatchObject({ status: "pending", taskId: "task-video" });
    expect(submittedRequest()).toMatchObject({
      model: videoCatalogId,
      aspectRatio: "9:16",
      duration: 4,
      resolution: "720p",
      audio: false,
    });
  });

  it("rejects invalid explicit options and delisted models without substituting", async () => {
    setActivePricingTariffs(videoCatalogSnapshot);
    mockSubmitGenerationTask.mockReset().mockResolvedValue({ id: "task-video", status: "queued" });
    const stream = { writeSSE: vi.fn(async () => {}) };
    const invalidInputs = [
      { modelId: videoCatalogId, aspectRatio: "16:9" },
      { modelId: videoCatalogId, duration: 5 },
      { modelId: videoCatalogId, resolution: "1080p" },
      { modelId: "veo-3.1-fast-generate-preview", audio: false },
      { modelId: "veo-3.1-fast-generate-preview", resolution: "720p" },
    ];
    for (const [index, input] of invalidInputs.entries()) {
      const result = await handleGenerateVideo(
        {
          toolUseId: `call-invalid-${index}`,
          name: "generate_video",
          input: { prompt: "A product video", ...input },
        },
        stream,
        videoHandlerContext(),
      );
      expect(result).toMatchObject({ status: "error", errorCode: "INVALID_VIDEO_PARAMETERS" });
    }
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();

    setActivePricingTariffs({ ...videoCatalogSnapshot, videoModels: [] });
    const delisted = await handleGenerateVideo(
      {
        toolUseId: "call-delisted",
        name: "generate_video",
        input: { prompt: "A product video", modelId: videoCatalogId },
      },
      stream,
      videoHandlerContext(),
    );
    expect(delisted).toMatchObject({ status: "error", errorCode: "INVALID_GENERATION_MODEL" });
    const delistedPreference = await handleGenerateVideo(
      {
        toolUseId: "call-delisted-preference",
        name: "generate_video",
        input: { prompt: "A product video" },
      },
      stream,
      { ...videoHandlerContext(), generationOverrides: { videoModelIds: [videoCatalogId] } },
    );
    expect(delistedPreference).toMatchObject({
      status: "error",
      errorCode: "INVALID_GENERATION_MODEL",
    });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("keeps built-in video defaults unchanged", async () => {
    mockSubmitGenerationTask.mockReset().mockResolvedValue({ id: "task-video", status: "queued" });
    const stream = { writeSSE: vi.fn(async () => {}) };
    const result = await handleGenerateVideo(
      {
        toolUseId: "call-built-in",
        name: "generate_video",
        input: { prompt: "A wide product video", modelId: "grok-imagine-video-1.5" },
      },
      stream,
      videoHandlerContext(),
    );
    expect(result).toMatchObject({ status: "pending" });
    expect(submittedRequest()).toMatchObject({
      model: "grok-imagine-video-1.5",
      aspectRatio: "16:9",
      duration: 5,
    });
    expect(submittedRequest()).not.toHaveProperty("resolution");
    expect(submittedRequest()).not.toHaveProperty("audio");
  });
});

describe("PixVerse Agent media selection", () => {
  const url = "https://example.com/frame.jpg";
  async function call(input: Record<string, unknown>) {
    mockSubmitGenerationTask.mockReset().mockResolvedValue({ id: "task-video", status: "queued" });
    return handleGenerateVideo(
      {
        toolUseId: "call",
        name: "generate_video",
        input: { prompt: "move", modelId: "pixverse-v7", ...input },
      },
      { writeSSE: vi.fn(async () => {}) },
      {
        ...videoHandlerContext(),
        referenceCatalog: [
          { id: "frame", url, label: "Frame", source: "attached", currentTurn: true },
        ],
        brandContext: {
          references: [{ url: "https://example.com/brand.png", useAsGenerationReference: true }],
          agentSummary: { promptPrefix: "", negativePrompt: "" },
        } as EmitActionContext["brandContext"],
        moodboardContext: {
          id: "board",
          name: "Board",
          styleSummary: "soft",
          referenceImages: ["https://example.com/board.png"],
        },
      },
    );
  }
  it.each([
    {},
    { videoInputMode: "first-frame" },
    { modelId: "seedance-2.6", videoInputMode: "first-frame" },
  ])("preserves the selected frame before adding context %o", async (options) => {
    expect(await call({ ...options, referenceIds: ["frame"] })).toMatchObject({
      status: "pending",
    });
    expect(submittedRequest()).toMatchObject({
      videoInputMode: "first-frame",
      referenceImages: [url],
    });
  });
  it("rejects auto without user-selected reference images even with context", async () => {
    expect(await call({ videoInputMode: "reference", aspectRatio: "auto" })).toMatchObject({
      status: "error",
      errorCode: "INVALID_VIDEO_PARAMETERS",
    });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });
  it("keeps context images for explicit reference mode", async () => {
    expect(
      await call({ referenceIds: ["frame"], videoInputMode: "reference", aspectRatio: "auto" }),
    ).toMatchObject({ status: "pending" });
    expect(submittedRequest()).toMatchObject({
      videoInputMode: "reference",
      aspectRatio: "auto",
      referenceImages: [url, "https://example.com/brand.png", "https://example.com/board.png"],
    });
  });
});
