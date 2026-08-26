import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmitActionContext, SSEStream } from "./emit-action";
import { emitToolAction } from "./emit-action";
import type { AgentToolHandler } from "./tool-execution";
import { getAgentToolDefinition } from "./tool-registry";
import { buildToolResult } from "./tool-result";

const stream: SSEStream = { writeSSE: vi.fn() };
const context = { toolResultTexts: [] } as unknown as EmitActionContext;
const moveShape = getAgentToolDefinition("move_shape");
const arrangeShapes = getAgentToolDefinition("arrange_shapes");

if (!moveShape || !arrangeShapes) {
  throw new Error("move_shape and arrange_shapes must be registered for emit-action tests");
}

const originalMoveShapeHandler = moveShape.handler;
const originalArrangeShapesHandler = arrangeShapes.handler;

afterEach(() => {
  moveShape.handler = originalMoveShapeHandler;
  arrangeShapes.handler = originalArrangeShapesHandler;
  context.toolResultTexts.length = 0;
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
