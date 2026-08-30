import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmitActionContext, SSEStream } from "./emit-action";
import { emitToolAction, prepareToolAction } from "./emit-action";
import type { AgentToolHandler } from "./tool-execution";
import { getAgentToolDefinition } from "./tool-registry";
import { buildToolResult } from "./tool-result";

const stream: SSEStream = { writeSSE: vi.fn() };
const context = { toolResultTexts: [] } as unknown as EmitActionContext;
const moveShape = getAgentToolDefinition("move_shape");
const arrangeShapes = getAgentToolDefinition("arrange_shapes");
const updateScript = getAgentToolDefinition("update_script");
const createScript = getAgentToolDefinition("create_script");

if (!moveShape || !arrangeShapes || !updateScript || !createScript) {
  throw new Error("canvas tools must be registered for emit-action tests");
}

const originalMoveShapeHandler = moveShape.handler;
const originalArrangeShapesHandler = arrangeShapes.handler;

afterEach(() => {
  moveShape.handler = originalMoveShapeHandler;
  arrangeShapes.handler = originalArrangeShapesHandler;
  context.toolResultTexts.length = 0;
  context.canvasShapeIds = undefined;
  context.canvasContext = undefined;
  context.enableCanvasHarness = undefined;
  context.updateScriptMode = undefined;
  context.userMessage = undefined;
  context.trustedUserText = undefined;
  context.clearRequiredTool = undefined;
  context.exclusiveToolName = undefined;
  context.exclusiveShapeId = undefined;
  vi.mocked(stream.writeSSE).mockClear();
});

describe("emitToolAction input validation", () => {
  it("rejects malformed input before a known tool handler runs", async () => {
    const handler = vi.fn<AgentToolHandler>();
    moveShape.handler = handler;

    const result = await emitToolAction(
      {
        toolUseId: "tool-invalid",
        name: "move_shape",
        input: { shapeId: "shape:hero", x: "far-right", y: 120 },
      },
      stream,
      context,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      toolCallId: "tool-invalid",
      toolName: "move_shape",
      status: "error",
      errorCode: "MODEL_TOOL_INPUT_INVALID",
    });
    expect(result.error).toMatch(/^Invalid input for tool move_shape/);
    expect(result.error?.length).toBeLessThanOrEqual(500);
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-invalid",
        text: expect.stringContaining("Retry the same tool with schema-valid values"),
      },
    ]);
  });

  it("passes parsed input to the registered handler", async () => {
    const handler = vi.fn<AgentToolHandler>().mockResolvedValue({ status: "success" });
    moveShape.handler = handler;

    const result = await emitToolAction(
      {
        toolUseId: "tool-valid",
        name: "move_shape",
        input: { shapeId: "shape:hero", x: 240, y: 120, untrustedExtra: "drop-me" },
      },
      stream,
      context,
    );

    expect(handler).toHaveBeenCalledWith(
      {
        toolUseId: "tool-valid",
        name: "move_shape",
        input: { shapeId: "shape:hero", x: 240, y: 120 },
      },
      stream,
      context,
    );
    expect(result).toMatchObject({
      toolCallId: "tool-valid",
      toolName: "move_shape",
      status: "success",
    });
    expect(context.toolResultTexts).toEqual([]);
  });

  it("keeps a localized correction on one tool and one shape", async () => {
    context.exclusiveToolName = "move_shape";
    context.canvasShapeIds = new Set(["shape:note", "shape:image"]);
    const prepareMove = (toolUseId: string, shapeId: string, y: number) =>
      prepareToolAction({ toolUseId, name: "move_shape", input: { shapeId, x: 100, y } }, context);
    const firstMove = await prepareMove("tool-move-note", "note", 40);
    const retrySameShape = await prepareMove("tool-retry-note", "shape:note", -80);
    const moveOtherShape = await prepareMove("tool-move-image", "shape:image", 320);
    const arrangeOtherShapes = await prepareToolAction(
      {
        toolUseId: "tool-arrange",
        name: "arrange_shapes",
        input: { layout: "free", positions: [{ shapeId: "shape:image", x: 100, y: 320 }] },
      },
      context,
    );

    expect(firstMove.success).toBe(true);
    expect(retrySameShape.success).toBe(true);
    expect(moveOtherShape).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_CANVAS_SCOPE_VIOLATION" },
    });
    expect(arrangeOtherShapes).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_CANVAS_SCOPE_VIOLATION" },
    });
  });

  it("rejects case-mismatched canvas shape ids before any handler runs", async () => {
    const handler = vi.fn<AgentToolHandler>();
    arrangeShapes.handler = handler;
    context.canvasShapeIds = new Set(["shape:Hero", "shape:copy"]);

    const result = await emitToolAction(
      {
        toolUseId: "tool-wrong-shape-id",
        name: "arrange_shapes",
        input: {
          layout: "row",
          positions: [
            { shapeId: "shape:hero", x: 0, y: 0 },
            { shapeId: "shape:copy", x: 100, y: 0 },
          ],
        },
      },
      stream,
      context,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "error",
      errorCode: "MODEL_CANVAS_SHAPE_NOT_FOUND",
      errorDetails: { missingShapeCount: 1 },
    });
    expect(context.toolResultTexts[0]?.text).toContain("exact case-sensitive IDs");
  });

  it("keeps superseded shapes out of ordinary V2 layouts", async () => {
    const handler = vi.fn<AgentToolHandler>().mockResolvedValue({ status: "success" });
    arrangeShapes.handler = handler;
    context.enableCanvasHarness = true;
    context.canvasShapeIds = new Set(["shape:old"]);
    context.canvasContext = {
      shapes: [
        {
          id: "shape:old",
          type: "image",
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          props: { supersededByShapeId: "shape:new" },
        },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
    };

    const rejected = await emitToolAction(
      {
        toolUseId: "tool-superseded",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "old", x: 0, y: 0 }],
        },
      },
      stream,
      context,
    );
    const allowed = await emitToolAction(
      {
        toolUseId: "tool-history",
        name: "arrange_shapes",
        input: {
          layout: "free",
          includeSuperseded: true,
          positions: [{ shapeId: "old", x: 10, y: 0 }],
        },
      },
      stream,
      context,
    );

    expect(rejected).toMatchObject({
      status: "error",
      errorCode: "MODEL_SUPERSEDED_SHAPE",
    });
    expect(allowed.status).toBe("success");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("strips unauthorized arrange dimensions when the user requires unchanged sizes", async () => {
    const handler = vi.fn<AgentToolHandler>().mockResolvedValue({ status: "success" });
    arrangeShapes.handler = handler;
    context.userMessage = "其他尺寸都保持现在这样";

    const result = await emitToolAction(
      {
        toolUseId: "tool-preserve-sizes",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "shape:note", x: 120, y: 80, w: 1260, h: 260 }],
        },
      },
      stream,
      context,
    );

    expect(result.status).toBe("success");
    expect(handler).toHaveBeenCalledWith(
      {
        toolUseId: "tool-preserve-sizes",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "shape:note", x: 120, y: 80 }],
        },
      },
      stream,
      context,
    );
  });

  it("rejects position actions that would not change the canvas", async () => {
    const handler = vi.fn<AgentToolHandler>();
    arrangeShapes.handler = handler;
    context.canvasShapeIds = new Set(["shape:product", "shape:note"]);
    context.canvasContext = {
      shapes: [
        { id: "shape:product", type: "image", x: 340, y: 120, w: 440, h: 440 },
        { id: "shape:note", type: "text", x: 340, y: 640, w: 960, h: 300 },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
    };

    const result = await emitToolAction(
      {
        toolUseId: "tool-no-op-arrange",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [
            { shapeId: "product", x: 340, y: 120 },
            { shapeId: "note", x: 340, y: 640, w: 960, h: 300 },
          ],
        },
      },
      stream,
      context,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "error",
      errorCode: "MODEL_CANVAS_ACTION_NO_OP",
    });
    expect(context.toolResultTexts[0]?.text).toContain("would not move or resize any shape");
  });

  it("allows arrangements outside the current viewport on the unbounded canvas", async () => {
    const handler = vi.fn<AgentToolHandler>().mockResolvedValue({ status: "success" });
    arrangeShapes.handler = handler;
    context.canvasShapeIds = new Set(["shape:product", "shape:note"]);
    context.canvasContext = {
      shapes: [
        { id: "shape:product", type: "image", x: 100, y: 100, w: 400, h: 400 },
        { id: "shape:note", type: "script", x: 100, y: 540, w: 400, h: 300 },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
    };

    const result = await emitToolAction(
      {
        toolUseId: "tool-outside-viewport",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [
            { shapeId: "product", x: 80, y: 80 },
            { shapeId: "note", x: 80, y: 540 },
          ],
        },
      },
      stream,
      context,
    );

    expect(handler).toHaveBeenCalledOnce();
    expect(result.status).toBe("success");
    expect(context.toolResultTexts).toEqual([]);
  });

  it("keeps the title unchanged when the request requires append mode", async () => {
    context.canvasShapeIds = new Set(["shape:checklist"]);
    context.updateScriptMode = "append";

    const result = await emitToolAction(
      {
        toolUseId: "tool-append",
        name: "update_script",
        input: {
          shapeId: "shape:checklist",
          title: "Unrequested new title",
          content: "Only the requested addition",
          mode: "replace",
        },
      },
      stream,
      context,
    );

    expect(result.status).toBe("dispatched");
    const actionEvent = vi
      .mocked(stream.writeSSE)
      .mock.calls.map(([event]) => event)
      .find((event) => event.event === "action");
    expect(JSON.parse(actionEvent?.data ?? "{}")).toMatchObject({
      _type: "update_script",
      shapeId: "shape:checklist",
      content: "Only the requested addition",
      mode: "append",
    });
    expect(JSON.parse(actionEvent?.data ?? "{}")).not.toHaveProperty("title");
  });

  it("preserves the committed primary artifact in the canvas action", async () => {
    const result = await emitToolAction(
      {
        toolUseId: "tool-definition",
        name: "create_script",
        input: {
          title: "Product definition",
          content: "The complete product definition.",
          primaryArtifact: "clothbound hardcover notebook for a museum gift shop",
          committedIdentity: "Museum Ledger",
          position: { x: 200, y: 160 },
        },
      },
      stream,
      context,
    );

    expect(result.status).toBe("dispatched");
    const actionEvent = vi
      .mocked(stream.writeSSE)
      .mock.calls.map(([event]) => event)
      .find((event) => event.event === "action");
    expect(JSON.parse(actionEvent?.data ?? "{}")).toMatchObject({
      _type: "create_script",
      primaryArtifact: "clothbound hardcover notebook for a museum gift shop",
      committedIdentity: "Museum Ledger",
    });
  });

  it("rejects an ambiguous primary artifact before any canvas action", async () => {
    const result = await prepareToolAction(
      {
        toolUseId: "tool-ambiguous-definition",
        name: "create_script",
        input: {
          title: "Product definition",
          content: "A product definition with alternatives.",
          primaryArtifact: "miniature desk clock / paperweight",
          position: { x: 200, y: 160 },
        },
      },
      context,
      undefined,
      true,
    );

    expect(result).toMatchObject({
      success: false,
      status: {
        status: "error",
        errorCode: "MODEL_ARTIFACT_DEFINITION_INVALID",
      },
    });
    expect(vi.mocked(stream.writeSSE)).not.toHaveBeenCalled();
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-ambiguous-definition",
        text: expect.stringContaining("choose one exact primary deliverable"),
      },
    ]);
  });

  it("rejects primitive model input before it can reach a handler", async () => {
    const handler = vi.fn<AgentToolHandler>();
    moveShape.handler = handler;

    const result = await emitToolAction(
      { toolUseId: "tool-primitive", name: "move_shape", input: "shape:secret" },
      stream,
      context,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      toolCallId: "tool-primitive",
      status: "error",
    });
    expect(result.error).not.toContain("shape:secret");
  });

  it("keeps unknown tools on the safe error path", async () => {
    const result = await emitToolAction(
      { toolUseId: "tool-unknown", name: "publish_everything", input: {} },
      stream,
      context,
    );

    expect(result).toMatchObject({
      toolCallId: "tool-unknown",
      toolName: "publish_everything",
      status: "error",
      error: "Unknown tool: publish_everything",
    });
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-unknown",
        text: "[publish_everything] Error: Unknown tool: publish_everything",
      },
    ]);
  });

  it("does not echo invalid enum values into feedback", async () => {
    const handler = vi.fn<AgentToolHandler>();
    arrangeShapes.handler = handler;

    const result = await emitToolAction(
      {
        toolUseId: "tool-enum",
        name: "arrange_shapes",
        input: { layout: "raw-secret-value", positions: [] },
      },
      stream,
      context,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(result.error).not.toContain("raw-secret-value");
    expect(context.toolResultTexts[0]?.text).not.toContain("raw-secret-value");
  });

  it("correlates repeated tool feedback by tool call id", async () => {
    const handler = vi.fn<AgentToolHandler>(async (tool, _stream, ctx) => {
      ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text: "Moved the valid shape" });
      return { status: "success" };
    });
    moveShape.handler = handler;
    const invalidTool = {
      toolUseId: "tool-bad",
      name: "move_shape",
      input: { shapeId: "shape:bad", x: "nope", y: 0 },
    };
    const validTool = {
      toolUseId: "tool-good",
      name: "move_shape",
      input: { shapeId: "shape:good", x: 10, y: 20 },
    };

    await emitToolAction(invalidTool, stream, context);
    await emitToolAction(validTool, stream, context);

    expect(buildToolResult(invalidTool, context.toolResultTexts)).toContain(
      "Retry the same tool with schema-valid values",
    );
    expect(buildToolResult(validTool, context.toolResultTexts)).toBe("Moved the valid shape");
  });
});
