import { describe, expect, it } from "vitest";
import { buildAgentSessionRequest } from "./model-request";
import { buildMessages } from "./prompt";

describe("canvas visual context", () => {
  it("is opt-in, bounded, shape-addressable, and ordered by selection then recency", () => {
    const shapes = Array.from({ length: 8 }, (_, index) => ({
      id: `shape:${index}`,
      type: "image",
      x: index * 100,
      y: 0,
      w: 100,
      h: 100,
      props: {
        assetUrl: `https://cdn.berryon.art/${index}.webp`,
        name: `Image ${index}`,
        generatedAt: index * 1_000,
      },
    }));
    const canvas = {
      shapes,
      selectedShapeIds: ["shape:1"],
      viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
    };

    expect(buildMessages([], "排列图片", canvas)[0].content).not.toContainEqual(
      expect.objectContaining({ type: "image" }),
    );

    const content = buildMessages([], "排列图片", canvas, {
      includeCanvasVisuals: true,
      groundVisualRoles: true,
      groundCanvasActions: true,
      referenceImages: ["https://cdn.berryon.art/7.webp"],
    })[0].content;
    if (!Array.isArray(content)) throw new Error("Expected multimodal content");
    expect(content.filter((block) => block.type === "image")).toEqual(
      [1, 7, 6, 5, 4, 3].map((index) => ({
        type: "image",
        url: `https://cdn.berryon.art/${index}.webp`,
      })),
    );
    const text = content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");
    expect(text).toContain("shapeId=shape:1");
    expect(text).toContain("shapeId=shape:7");
    expect(text).toMatch(
      /Reference images provide source constraints or edit inputs[\s\S]*leave unrelated or superseded shapes unchanged[\s\S]*Never invent names, logos[\s\S]*\[Current user request\]\n排列图片$/,
    );
  });

  it("keeps canvas-action grounding when observation replaces host-pushed images", () => {
    const content = buildMessages(
      [],
      "整理最终产品图",
      {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      { groundCanvasActions: true },
    )[0].content;
    if (!Array.isArray(content)) throw new Error("Expected structured content");
    expect(content.at(-1)).toMatchObject({
      type: "text",
      text: expect.stringContaining("Read-only observation tools are always allowed"),
    });
  });

  it("uses read_canvas as the only visual channel for V2 layouts", () => {
    const referenceUrl = "https://img.berryon.art/projects/p/images/final.png";
    const { request } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "把最终产品图和包装图排好",
      canvasContext: {
        shapes: [
          {
            id: "shape:final",
            type: "image",
            x: 0,
            y: 0,
            w: 512,
            h: 512,
            props: { assetUrl: referenceUrl },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "read_canvas",
          description: "Read canvas",
          inputSchema: { type: "object" },
          parallelSafe: true,
        },
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      referenceImages: [referenceUrl],
      enableCanvasVision: true,
      enableCanvasHarness: true,
    });

    const content = request.initialMessages[0]?.content;
    if (!Array.isArray(content)) throw new Error("Expected structured content");
    expect(content).not.toContainEqual({ type: "image", url: referenceUrl });
    expect(JSON.stringify(content)).toContain(referenceUrl);
    expect(request.requiredToolName).toBe("arrange_shapes");
  });

  it("keeps visible superseded shapes in complete read-only inventories", () => {
    const canvasContext = {
      shapes: [
        {
          id: "shape:final",
          type: "image",
          x: 0,
          y: 0,
          w: 512,
          h: 512,
          props: {
            assetUrl: "https://img.berryon.art/final.png",
            primaryArtifact: "hidden semantic product form",
          },
        },
        {
          id: "shape:old",
          type: "image",
          x: 600,
          y: 0,
          w: 320,
          h: 320,
          props: {
            assetUrl: "https://img.berryon.art/old.png",
            supersededByShapeId: "shape:final",
          },
        },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
    };
    const tools = [
      {
        name: "delete_shape",
        description: "Delete",
        inputSchema: { type: "object" as const },
        parallelSafe: false,
      },
    ];

    const current = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "先告诉我当前画布由哪些部分组成",
      canvasContext,
      tools,
      enableCanvasHarness: true,
    });
    const history = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "删掉那张旧参考图",
      canvasContext,
      tools,
      enableCanvasHarness: true,
    });

    expect(JSON.stringify(current.request.initialMessages)).toContain("shape:final");
    expect(JSON.stringify(current.request.initialMessages)).toContain("shape:old");
    expect(JSON.stringify(current.request.initialMessages)).not.toContain(
      "hidden semantic product form",
    );
    expect(current.contextBudget.shapeCount).toBe(2);
    expect(JSON.stringify(history.request.initialMessages)).toContain("shape:old");
    expect(JSON.stringify(history.request.initialMessages)).toContain(
      "hidden semantic product form",
    );
    expect(history.contextBudget.shapeCount).toBe(2);
    expect(history.request.requiredToolName).toBe("delete_shape");
  });

  it("requires the generation tool for an explicit V2 image revision", () => {
    const { request } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage:
        "这个方向可以。请基于当前效果图再精炼一版：减少装饰，把材质接缝和边缘处理做得更可信，相机轮廓不要变。",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "generate_image",
          description: "Generate image",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      referenceImages: ["https://cdn.berryon.art/current-product.webp"],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBe("generate_image");
    expect(request.tools.map((tool) => tool.name)).toEqual(["generate_image"]);
  });

  it("does not force a dependent canvas action past an unresolved generation failure", () => {
    const { request, guardrailResponseText } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "把最终产品图和包装图排好",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      taskSummaries: [
        {
          id: "failed-packaging",
          type: "image_generate",
          status: "failed",
          source: "agent",
          prompt: "A packaging front for the current product",
          errorCode: "TIMEOUT",
          resultCount: 0,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBeUndefined();
    expect(request.tools).toEqual([]);
    expect(JSON.stringify(request.initialMessages)).toContain("Unavailable Generation Outputs");
    expect(guardrailResponseText).toContain("生成失败 / TIMEOUT");
    expect(guardrailResponseText).toContain("包装图");
    expect(guardrailResponseText).toContain("重新生成包装图");
  });

  it("explains an uncertain provider submission without offering an automatic replay", () => {
    const { request, guardrailResponseText } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "把刚才生成的包装图和产品图排好",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      taskSummaries: [
        {
          id: "unknown-packaging",
          type: "image_generate",
          status: "running",
          executionPhase: "submission_unknown",
          source: "agent",
          artifactIntent: "rigid-box packaging front",
          resultCount: 0,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.tools).toEqual([]);
    expect(guardrailResponseText).toContain("提交状态暂时无法确认");
    expect(guardrailResponseText).toContain("不会自动重复提交");
    expect(guardrailResponseText).toContain("等核对完成后再继续");
    expect(guardrailResponseText).not.toContain("重新生成");
  });

  it("allows an explicit request to continue with only existing canvas items", () => {
    const { request, guardrailResponseText } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "先不管失败的包装图，只用现有元素排版",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      taskSummaries: [
        {
          id: "failed-packaging",
          type: "image_generate",
          status: "failed",
          source: "agent",
          prompt: "A packaging front for the current product",
          errorCode: "TIMEOUT",
          resultCount: 0,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBe("arrange_shapes");
    expect(request.tools.map((tool) => tool.name)).toEqual(["arrange_shapes"]);
    expect(JSON.stringify(request.system)).not.toContain("Generation Recovery Gate");
    expect(guardrailResponseText).toBeUndefined();
  });

  it("does not block an unrelated canvas action after a generation failure", () => {
    const { request, guardrailResponseText } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "把现有图片排成一行",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      taskSummaries: [
        {
          id: "failed-packaging",
          type: "image_generate",
          status: "failed",
          source: "agent",
          errorCode: "TIMEOUT",
          resultCount: 0,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBe("arrange_shapes");
    expect(guardrailResponseText).toBeUndefined();
  });

  it("removes every mutating tool from an explicit read-only critique", () => {
    const { request } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "先别再动画布。只告诉我一个最影响阅读顺序、而且只靠移动位置就能修的问题。",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "read_canvas",
          description: "Read",
          inputSchema: { type: "object" },
          parallelSafe: true,
        },
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
        {
          name: "update_script",
          description: "Update",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
        {
          name: "generate_image",
          description: "Generate",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBe("read_canvas");
    expect(request.tools.map((tool) => tool.name)).toEqual(["read_canvas"]);
  });

  it("limits a localized correction to canvas reads and one move tool", () => {
    const { request } = buildAgentSessionRequest({
      chatHistory: [],
      currentMessage: "仅调整这一处对齐问题，其他元素不要动。",
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      tools: [
        {
          name: "read_canvas",
          description: "Read",
          inputSchema: { type: "object" },
          parallelSafe: true,
        },
        {
          name: "move_shape",
          description: "Move",
          inputSchema: {
            type: "object",
            properties: {
              shapeId: { type: "string" },
              x: { type: "number" },
              y: { type: "number" },
              relative: {
                type: "object",
                properties: {
                  referenceShapeIds: { type: "array", items: { type: "string" } },
                  side: { type: "string" },
                  align: { type: "string" },
                  gap: { type: "number" },
                },
                required: ["referenceShapeIds", "side", "align", "gap"],
              },
            },
          },
          parallelSafe: false,
        },
        {
          name: "arrange_shapes",
          description: "Arrange",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
        {
          name: "update_script",
          description: "Update",
          inputSchema: { type: "object" },
          parallelSafe: false,
        },
      ],
      enableCanvasHarness: true,
    });

    expect(request.requiredToolName).toBe("move_shape");
    expect(request.exclusiveToolName).toBe("move_shape");
    expect(request.tools.map((tool) => tool.name)).toEqual(["read_canvas", "move_shape"]);
    expect(request.tools[1]?.inputSchema).toMatchObject({
      required: ["shapeId", "relative"],
      properties: {
        shapeId: { type: "string" },
        relative: { type: "object" },
      },
    });
    expect(request.tools[1]?.inputSchema.properties).not.toHaveProperty("x");
    expect(request.tools[1]?.inputSchema.properties).not.toHaveProperty("y");
  });
});
