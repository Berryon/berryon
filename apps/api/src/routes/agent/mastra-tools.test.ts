import { expect, it, vi } from "vitest";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { DocumentReviewReceipts } from "./definition-tool-guard";
import type { EmitActionContext } from "./emit-action";
import type { ToolRecord } from "./mastra-runtime-result";
import { buildMastraTools } from "./mastra-tools";
import { buildAgentTools } from "./tools";

it("streams each tool lifecycle through acknowledgement and persists success or failure", async () => {
  for (const acknowledgement of ["success", "error", "timeout"] as const) {
    const events: Array<{ event: string; data: string }> = [];
    const records: ToolRecord[] = [];
    const documentReceipts = new DocumentReviewReceipts();
    const script = { title: "Test", content: "Hello", position: { x: 0, y: 0 } };
    documentReceipts.record([{ toolCallId: "call-1", toolName: "create_script", args: script }]);
    const tools = buildMastraTools({
      request: {
        system: [],
        initialMessages: [],
        tools: (await buildAgentTools()).filter((tool) => tool.name === "create_script"),
        maxOutputTokens: 128,
        disableParallelToolCalls: false,
      },
      emitCtx: {
        documentReceipts,
        aiService: createMockServices().aiService,
        runId: "run",
        projectId: "project",
        userId: "user",
        toolResultTexts: [],
      },
      stream: {
        aborted: false,
        writeSSE: async (event) => {
          events.push(event);
        },
      },
      toolRecords: records,
      stop: vi.fn(),
      clearRequiredTool: vi.fn(),
      clearRequiredObservationTool: vi.fn(),
      observeCanvasImages: vi.fn(),
      confirmCanvasAction: async () => {
        const statuses = events
          .filter((event) => event.event === "action_status")
          .map((event) => JSON.parse(event.data));
        expect(statuses.map((status) => status.status)).toEqual(["pending"]);
        if (acknowledgement === "timeout") return null;
        return {
          status: acknowledgement,
          error: acknowledgement === "error" ? "Save failed" : undefined,
        } as never;
      },
    });
    const execution = tools.create_script!.execute!(script, {
      agent: { toolCallId: "call-1" },
    } as never);
    if (acknowledgement === "timeout")
      await expect(execution).rejects.toThrow("acknowledgement timed out");
    else await execution;
    const statuses = events
      .filter((event) => event.event === "action_status")
      .map((event) => JSON.parse(event.data));
    expect(statuses).toHaveLength(2);
    expect(statuses[1]).toMatchObject({
      toolCallId: "call-1",
      status: acknowledgement === "success" ? "success" : "error",
      durationMs: expect.any(Number),
    });
    expect(buildAssistantActionSegments(records.map((record) => record.status))).toEqual([
      { type: "action", action: statuses[1] },
    ]);
  }
});

it("keeps the declared move schema without request-specific overrides", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "move_shape",
    ),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
  };
  const tools = buildMastraTools({
    request,
    emitCtx: {
      aiService,
      runId: "run-1",
      userId: "user-1",
      projectId: "project-1",
      toolResultTexts: [],
    },
    stream: { aborted: false, writeSSE: vi.fn(async () => undefined) },
    toolRecords: [],
    stop: vi.fn(),
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
  });
  const inputSchema = tools.move_shape?.inputSchema as
    | { safeParse(input: unknown): { success: boolean } }
    | undefined;
  if (!inputSchema) throw new Error("Expected move_shape input schema");

  expect(inputSchema.safeParse({ shapeId: "shape:note", x: 1, y: 2 }).success).toBe(true);
  expect(
    inputSchema.safeParse({
      shapeId: "shape:note",
      relative: {
        referenceShapeIds: ["shape:image"],
        side: "above",
        align: "center",
        gap: 40,
      },
    }).success,
  ).toBe(true);
});

it("preserves rejected model input in Mastra tool evidence", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "move_shape",
    ),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
  };
  const toolRecords: ToolRecord[] = [];
  const emitCtx: EmitActionContext = {
    aiService,
    runId: "run-1",
    userId: "user-1",
    projectId: "project-1",
    toolResultTexts: [],
    canvasShapeIds: new Set(["shape:current"]),
  };
  const tools = buildMastraTools({
    request,
    emitCtx,
    stream: { aborted: false, writeSSE: vi.fn(async () => undefined) },
    toolRecords,
    stop: vi.fn(),
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
  });

  await tools.move_shape?.execute?.({ shapeId: "shape:missing", x: 1, y: 2 }, {
    agent: { toolCallId: "call-1" },
  } as never);
  await expect(
    tools.move_shape?.execute?.({ shapeId: "shape:missing", x: 1, y: 2 }, {
      agent: { toolCallId: "call-2" },
    } as never),
  ).rejects.toThrow("Agent V2 protocol violation after repeated invalid tool input");

  expect(toolRecords).toMatchObject([
    {
      tool: { input: { shapeId: "shape:missing" } },
      status: { errorCode: "MODEL_CANVAS_SHAPE_NOT_FOUND" },
    },
    {
      tool: { input: { shapeId: "shape:missing" } },
      status: { errorCode: "MODEL_CANVAS_SHAPE_NOT_FOUND" },
    },
  ]);
});

it("rejects unknown generation reference IDs before creating a paid task", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools()).filter((tool) => tool.name === "generate_image"),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
  };
  const toolRecords: ToolRecord[] = [];
  const tools = buildMastraTools({
    request,
    emitCtx: {
      aiService,
      runId: "run-1",
      userId: "user-1",
      projectId: "project-1",
      toolResultTexts: [],
      referenceCatalog: [
        {
          id: "current",
          url: "https://img.berryon.ai/projects/project-1/current.png",
          label: "current",
          source: "attached",
          currentTurn: true,
        },
      ],
    },
    stream: { aborted: false, writeSSE: vi.fn(async () => undefined) },
    toolRecords,
    stop: vi.fn(),
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
  });

  const result = await tools.generate_image?.execute?.(
    {
      prompt: "Create a product image.",
      artifactIntent: "independent product hero image",
      referenceIds: ["missing"],
    },
    { agent: { toolCallId: "call-generate" } } as never,
  );

  expect(result).toContain("reference IDs are unavailable");
  expect(toolRecords[0]?.status).toMatchObject({
    status: "error",
    errorCode: "MODEL_REFERENCE_NOT_FOUND",
    errorDetails: { unknownReferenceIds: ["missing"] },
  });
});

it("returns confirmed post-layout canvas state to the model", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "arrange_shapes",
    ),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
  };
  const stop = vi.fn();
  const confirmedCanvas = {
    shapes: [
      { id: "shape:product", type: "image", x: 0, y: 0, w: 100, h: 100 },
      { id: "shape:packaging", type: "image", x: 120, y: 0, w: 100, h: 100 },
      { id: "shape:note", type: "script", x: 0, y: 120, w: 220, h: 100 },
    ],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
  };
  const confirmCanvasAction = vi.fn(async () => ({
    status: "success" as const,
    canvasContext: confirmedCanvas,
  }));
  const writeSSE = vi.fn<(event: { event: string; data: string }) => Promise<void>>(
    async () => undefined,
  );
  const emitCtx: EmitActionContext = {
    aiService,
    runId: "run-1",
    userId: "user-1",
    projectId: "project-1",
    userMessage: "整理成一页简洁的评审版",
    toolResultTexts: [],
    canvasShapeIds: new Set(["shape:note"]),
    canvasContext: {
      shapes: [{ id: "shape:note", type: "script", x: 0, y: 0, w: 400, h: 300 }],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
    },
  };
  const tools = buildMastraTools({
    request,
    emitCtx,
    stream: { aborted: false, writeSSE },
    toolRecords: [],
    stop,
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    confirmCanvasAction,
    observeCanvasImages: vi.fn(),
  });

  const result = await tools.arrange_shapes?.execute?.(
    {
      layout: "free",
      positions: [{ shapeId: "shape:note", x: 0, y: 120 }],
    },
    { agent: { toolCallId: "call-arrange" } } as never,
  );

  expect(result).toContain("[arrange_shapes] Canvas action succeeded");
  expect(result).toContain("Verified post-action canvas state");
  expect(result).toContain('"shape:product"');
  expect(result).toContain('"shape:packaging"');
  expect(result).toContain('"shape:note"');
  expect(result).toContain('"layoutFacts"');
  expect(confirmCanvasAction).toHaveBeenCalledWith("call-arrange");
  expect(emitCtx.canvasContext).toEqual(confirmedCanvas);
  const actionEvent = writeSSE.mock.calls
    .map(([event]) => event)
    .find((event) => event.event === "action");
  expect(JSON.parse(actionEvent?.data ?? "{}")).toMatchObject({
    _type: "arrange_shapes",
    fitContent: true,
  });
  expect(stop).not.toHaveBeenCalled();
});

it("uses actual post-layout bounds for one bounded presentation correction", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "arrange_shapes",
    ),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
    requiredToolName: "arrange_shapes",
  };
  const imbalancedCanvas = {
    shapes: [
      { id: "shape:definition", type: "script", x: 0, y: 0, w: 320, h: 1282 },
      { id: "shape:packaging", type: "image", x: 368, y: 0, w: 320, h: 320 },
      { id: "shape:ecommerce", type: "image", x: 736, y: 0, w: 180, h: 320 },
      { id: "shape:social", type: "image", x: 964, y: 0, w: 180, h: 320 },
    ],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
  };
  const balancedCanvas = {
    shapes: [
      { id: "shape:definition", type: "script", x: 0, y: 0, w: 600, h: 320 },
      { id: "shape:packaging", type: "image", x: 648, y: 0, w: 320, h: 320 },
      { id: "shape:ecommerce", type: "image", x: 1016, y: 0, w: 180, h: 320 },
      { id: "shape:social", type: "image", x: 1244, y: 0, w: 180, h: 320 },
    ],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
  };
  const confirmCanvasAction = vi
    .fn()
    .mockResolvedValueOnce({ status: "success" as const, canvasContext: imbalancedCanvas })
    .mockResolvedValueOnce({ status: "success" as const, canvasContext: balancedCanvas });
  const clearRequiredTool = vi.fn();
  const toolRecords: ToolRecord[] = [];
  const emitCtx: EmitActionContext = {
    aiService,
    runId: "run-1",
    userId: "user-1",
    projectId: "project-1",
    userMessage: "最后把品牌说明、包装、电商和社交素材整理成一页提案，按这个顺序排好。",
    toolResultTexts: [],
    canvasShapeIds: new Set(imbalancedCanvas.shapes.map((shape) => shape.id)),
    canvasContext: {
      ...imbalancedCanvas,
      shapes: imbalancedCanvas.shapes.map((shape, index) => ({ ...shape, x: index * 10 })),
    },
  };
  const tools = buildMastraTools({
    request,
    emitCtx,
    stream: { aborted: false, writeSSE: vi.fn(async () => undefined) },
    toolRecords,
    stop: vi.fn(),
    clearRequiredTool,
    clearRequiredObservationTool: vi.fn(),
    confirmCanvasAction,
    observeCanvasImages: vi.fn(),
  });
  const firstPositions = imbalancedCanvas.shapes.map((shape) => ({
    shapeId: shape.id,
    x: shape.x,
    y: shape.y,
  }));
  const secondPositions = balancedCanvas.shapes.map((shape) => ({
    shapeId: shape.id,
    x: shape.x,
    y: shape.y,
    w: shape.w,
    h: shape.h,
  }));

  const firstResult = await tools.arrange_shapes?.execute?.(
    { layout: "free", positions: firstPositions },
    { agent: { toolCallId: "call-arrange-1" } } as never,
  );
  expect(firstResult).toContain("verified one-page proposal remains geometrically imbalanced");
  expect(toolRecords[0]?.status).toMatchObject({
    status: "retry",
    errorCode: "MODEL_LAYOUT_POSTCONDITION_UNMET",
    errorDetails: {
      heightRatio: 4.01,
      otherSpanRatio: 0.25,
    },
  });
  expect(clearRequiredTool).not.toHaveBeenCalledWith("arrange_shapes");

  const secondResult = await tools.arrange_shapes?.execute?.(
    { layout: "free", positions: secondPositions },
    { agent: { toolCallId: "call-arrange-2" } } as never,
  );

  expect(secondResult).toContain("Verified post-action canvas state");
  expect(toolRecords[1]?.status.status).toBe("success");
  expect(clearRequiredTool).toHaveBeenCalledWith("arrange_shapes");
});

it("grounds a required canvas read in every active shape on a small canvas", async () => {
  const { aiService } = createMockServices();
  const request: AgentModelSessionRequest = {
    system: [],
    initialMessages: [],
    tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "read_canvas",
    ),
    maxOutputTokens: 128,
    disableParallelToolCalls: false,
    requiredToolName: "read_canvas",
  };
  const toolRecords: ToolRecord[] = [];
  const shapes = [
    { id: "shape:copy", type: "script", x: 0, y: 0, w: 100, h: 100 },
    { id: "shape:product", type: "image", x: 120, y: 0, w: 100, h: 100 },
    { id: "shape:packaging", type: "image", x: 240, y: 0, w: 100, h: 100 },
    {
      id: "shape:reference",
      type: "image",
      x: 240,
      y: 120,
      w: 100,
      h: 100,
      props: { supersededByShapeId: "shape:product" },
    },
  ];
  const tools = buildMastraTools({
    request,
    emitCtx: {
      aiService,
      runId: "run-1",
      userId: "user-1",
      projectId: "project-1",
      toolResultTexts: [],
      canvasContext: {
        shapes,
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
    },
    stream: { aborted: false, writeSSE: vi.fn(async () => undefined) },
    toolRecords,
    stop: vi.fn(),
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
  });

  const result = await tools.read_canvas?.execute?.(
    { shapeIds: ["shape:copy", "shape:product", "shape:packaging"] },
    { agent: { toolCallId: "call-read" } } as never,
  );

  expect(toolRecords[0]?.tool.input).toEqual({
    shapeIds: shapes.map((shape) => shape.id),
  });
  expect(JSON.parse(String(result))).toMatchObject({
    mode: "read",
    shapes: shapes.map((shape) => ({ id: shape.id })),
  });
});

it("keeps newer reference assets when a canvas ACK arrives with an older snapshot", async () => {
  const canvasContext = {
    snapshotSequence: 4,
    shapes: [
      {
        id: "shape:card",
        type: "image",
        x: 0,
        y: 0,
        w: 64,
        h: 64,
        props: { assetUrl: "https://img.berryon.ai/fixtures/new.png" },
      },
    ],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 128, h: 128 },
  };
  const documentReceipts = new DocumentReviewReceipts();
  const script = { title: "Note", content: "Card layout", position: { x: 20, y: 40 } };
  documentReceipts.record([
    { toolCallId: "fixture-card", toolName: "create_script", args: script },
  ]);
  const emitCtx: EmitActionContext = {
    documentReceipts,
    runId: "fixture",
    userId: "user",
    projectId: "project",
    aiService: createMockServices().aiService,
    toolResultTexts: [],
    canvasContext,
  };
  const tools = buildMastraTools({
    request: {
      system: [],
      initialMessages: [],
      maxOutputTokens: 256,
      disableParallelToolCalls: false,
      tools: (await buildAgentTools()).filter((tool) => tool.name === "create_script"),
    },
    emitCtx,
    stream: { aborted: false, writeSSE: vi.fn() },
    toolRecords: [],
    stop: vi.fn(),
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
    confirmCanvasAction: async () => ({
      status: "success",
      canvasContext: {
        ...canvasContext,
        snapshotSequence: 3,
        shapes: [
          {
            ...canvasContext.shapes[0],
            props: { assetUrl: "https://img.berryon.ai/fixtures/old.png" },
          },
        ],
      },
    }),
  });
  await tools.create_script!.execute!(script, {
    agent: { toolCallId: "fixture-card" },
  } as never);
  expect(emitCtx.canvasContext).toBe(canvasContext);
  expect([...emitCtx.canvasShapeIds!]).toEqual(["shape:card"]);
});
