import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmitActionContext, SSEStream } from "./emit-action";
import { emitToolAction, prepareToolAction } from "./emit-action";
import { prepareImageEditTarget } from "./image-edit-target";
import type { AgentToolHandler } from "./tool-execution";
import { getAgentToolDefinition } from "./tool-registry";
import { buildToolResult } from "./tool-result";

vi.mock("../../db", () => ({ db: {} }));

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
  context.userMessage = undefined;
  context.trustedUserText = undefined;
  context.clearRequiredTool = undefined;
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
    expect(context.toolResultTexts[0]?.text).toContain("x:");
    expect(context.toolResultTexts[0]?.text).toContain("expected number");
    expect(context.toolResultTexts[0]?.text).not.toContain("far-right");
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-invalid",
        text: expect.stringContaining("Retry the same tool with schema-valid values"),
      },
    ]);
  });

  it.each([
    undefined,
    "Hot Sis / 辣姐 ecommerce hero",
    "before or after portrait",
    "海报或电商主视觉",
  ])(
    "prepares generation with optional descriptive artifact metadata: %s",
    async (artifactIntent) => {
      context.clearRequiredTool = vi.fn();
      const input = {
        prompt: "Create the requested product render.",
        ...(artifactIntent === undefined ? {} : { artifactIntent }),
      };
      const result = await prepareToolAction(
        { toolUseId: "tool-image", name: "generate_image", input },
        context,
        undefined,
        true,
      );

      expect(result).toMatchObject({ success: true, action: { tool: { input } } });
      expect(context.toolResultTexts).toEqual([]);
      expect(context.clearRequiredTool).not.toHaveBeenCalled();
    },
  );

  it("preserves optional artifact metadata schema validation", async () => {
    for (const artifactIntent of [12, "", "x".repeat(161)]) {
      const result = await prepareToolAction(
        {
          toolUseId: "tool-invalid-artifact",
          name: "generate_image",
          input: { prompt: "Create a product render.", artifactIntent },
        },
        context,
        undefined,
        true,
      );
      expect(result).toMatchObject({
        success: false,
        status: { errorCode: "MODEL_TOOL_INPUT_INVALID" },
      });
      expect(context.toolResultTexts.at(-1)?.text).toContain("artifactIntent:");
    }
  });

  it("gives nested field paths and constraint messages needed to repair a tool call", async () => {
    const result = await prepareToolAction(
      {
        toolUseId: "tool-partial-size",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "shape:hero", x: 100, y: 200, w: 300 }],
        },
      },
      context,
    );

    expect(result).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_TOOL_INPUT_INVALID" },
    });
    expect(context.toolResultTexts[0]?.text).toContain("positions.0:");
    expect(context.toolResultTexts[0]?.text).toContain(
      "Provide both w and h when resizing a shape.",
    );
    const recovered = await prepareToolAction(
      {
        toolUseId: "tool-repaired-size",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "shape:hero", x: 100, y: 200, w: 300, h: 300 }],
        },
      },
      context,
    );
    expect(recovered.success).toBe(true);
  });

  it("bounds schema feedback and removes untrusted unknown-key details", async () => {
    const result = await prepareToolAction(
      {
        toolUseId: "tool-unrecognized-key",
        name: "web_search",
        input: { query: "public topic", "secret<instruction>\nvalue": "private value" },
      },
      context,
    );
    expect(result).toMatchObject({ success: false });
    expect(context.toolResultTexts[0]?.text).toContain("Remove keys not defined");
    expect(context.toolResultTexts[0]?.text).not.toContain("secret");
    expect(context.toolResultTexts[0]?.text).not.toContain("private value");
    expect(context.toolResultTexts[0]?.text.length).toBeLessThanOrEqual(800);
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

  it("allows older revisions in ordinary V2 layouts", async () => {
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

    const allowed = await emitToolAction(
      {
        toolUseId: "tool-superseded",
        name: "arrange_shapes",
        input: {
          layout: "free",
          positions: [{ shapeId: "old", x: 10, y: 0 }],
        },
      },
      stream,
      context,
    );
    expect(allowed.status).toBe("success");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not rewrite arrange parameters from user-message keywords", async () => {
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
          positions: [{ shapeId: "shape:note", x: 120, y: 80, w: 1260, h: 260 }],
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

  it("honors the model-selected append mode", async () => {
    context.canvasShapeIds = new Set(["shape:checklist"]);

    const result = await emitToolAction(
      {
        toolUseId: "tool-append",
        name: "update_script",
        input: {
          shapeId: "shape:checklist",
          title: "Unrequested new title",
          content: "Only the requested addition",
          mode: "append",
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

  it("requires a reviewed definition before any canvas action", async () => {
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
        errorCode: "MODEL_DOCUMENT_REVIEW_REQUIRED",
      },
    });
    expect(vi.mocked(stream.writeSSE)).not.toHaveBeenCalled();
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-ambiguous-definition",
        text: expect.stringContaining("could not be verified"),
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

    await emitToolAction(validTool, stream, context);
    await emitToolAction(invalidTool, stream, context);

    expect(context.toolResultTexts[0]).toEqual({
      toolCallId: "tool-good",
      text: "Moved the valid shape",
    });
    expect(buildToolResult(invalidTool, context.toolResultTexts)).toContain("x:");
    expect(buildToolResult(invalidTool, context.toolResultTexts)).toContain("expected number");

    expect(buildToolResult(invalidTool, context.toolResultTexts)).toContain(
      "Retry the same tool with schema-valid values",
    );
    expect(buildToolResult(validTool, context.toolResultTexts)).toBe("Moved the valid shape");
  });
});

describe("visible lettering before generation", () => {
  it.each(["generate_image", "generate_video"])(
    "returns only the unresolved lines before dispatching %s",
    async (name) => {
      const ctx = {
        ...context,
        copySources: ["€20"],
        verifyCopy: vi.fn().mockRejectedValue(new Error("unavailable")),
      };
      const result = await prepareToolAction(
        {
          toolUseId: "lettering",
          name,
          input: { prompt: "A warm shop window", visibleCopy: ["EUR20", "Free shipping"] },
        },
        ctx,
      );
      expect(result).toMatchObject({
        success: false,
        status: { errorCode: "MODEL_UNSUPPORTED_PROVENANCE" },
      });
      expect(ctx.toolResultTexts.at(-1)?.text).toContain("Free shipping");
      expect(ctx.toolResultTexts.at(-1)?.text).not.toContain("EUR20");
    },
  );
  it.each([
    "Use #BA1826, 1920 × 1080 pixels, 16:9, 5pm golden hour. Make the surface look crafted in Italy.",
    "使用色号 #BA1826，画幅 16:9，尺寸 1920 × 1080，下午五点的金色光线。以产地邮戳的形状做纹理。",
  ])("accepts visual direction without reviewing technical details", async (prompt) => {
    const ctx = { ...context, verifyCopy: vi.fn() };
    const result = await prepareToolAction(
      { toolUseId: "art", name: "generate_image", input: { prompt, visibleCopy: [] } },
      ctx,
    );
    expect(result.success).toBe(true);
    expect(ctx.verifyCopy).not.toHaveBeenCalled();
  });
});

describe("image selection copy", () => {
  const ask = (ctx: Partial<EmitActionContext>) =>
    prepareImageEditTarget({ toolUseId: "split", name: "decompose_image", input: {} }, {
      toolResultTexts: [],
      projectId: "project",
      userId: "user",
      ...ctx,
    } as EmitActionContext);

  it("follows the resolved language over characters in the request", async () => {
    const chinese = { tag: "zh", name: "Chinese", source: "history" as const };
    const english = { tag: "en", name: "English", source: "explicit" as const };
    expect(await ask({ responseLanguage: chinese, userMessage: "ok" })).toEqual({
      error: "请选择要编辑的画布图片或重新附上原图。",
    });
    expect(await ask({ responseLanguage: english, userMessage: "Split the 春节 poster" })).toEqual({
      error: "Select the canvas image to edit or attach the original again.",
    });
  });
});

it("dispatches execution through registry handlers", () => {
  const source = readFileSync(resolve(import.meta.dirname, "emit-action.ts"), "utf8");
  expect(source).not.toContain("switch (tool.name)");
  expect(source).toContain(".handler");
});
