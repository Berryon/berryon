import { describe, expect, it } from "vitest";
import { requestsExactCanvasDimensions } from "./agent-visible-text";
import { buildAgentVisibleTextBoundary, streamFinalText } from "./mastra-runtime-result";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

describe("agent visible text", () => {
  it("removes internal shape labels, known dimensions, and dangling location prose", () => {
    const boundary = {
      internalShapeIds: ["shape:FGwmAQ4UCuZsL3bNJ913t"],
      internalPositions: [{ x: 880, y: 100, w: 560, h: 560 }],
    };
    expect(
      stripServerGenerationTaskClaims(
        "产品主视觉图（image，shape:FGwmAQ4UCuZsL3bNJ913t）\n- 560×560 方形，位于（880, 100）。",
        boundary,
      ),
    ).toBe("产品主视觉图\n- 方形。");
    expect(
      stripServerGenerationTaskClaims(
        "产品图编号为 FGwmAQ4...，图上被标记为 superseded。",
        boundary,
      ),
    ).toBe("产品图编号为 该元素，图上被标记为 已被替代。");
    expect(
      stripServerGenerationTaskClaims("文字卡片位置约，尺寸 420×1278，纵向排版。", {
        internalPositions: [{ x: 640, y: 80, w: 420, h: 1278 }],
      }),
    ).toBe("文字卡片纵向排版。");
    expect(
      stripServerGenerationTaskClaims("产品图（左侧，880, 100），文案（宽 420）。", {
        internalPositions: [
          { x: 880, y: 100, w: 560, h: 560 },
          { x: 640, y: 80, w: 420, h: 1278 },
        ],
      }),
    ).toBe("产品图（左侧），文案。");
    expect(
      stripServerGenerationTaskClaims("文字卡片宽度只有 420，所以它只垫在产品图下面。", {
        internalPositions: [{ x: 640, y: 720, w: 420, h: 1278 }],
      }),
    ).toBe("所以它只垫在产品图下面。");
    expect(
      stripServerGenerationTaskClaims(
        "- 位于（640, 80），尺寸约 420×1278\n- 位于（880, 100），1:1 方形",
        {
          internalPositions: [
            { x: 640, y: 80, w: 420, h: 1278 },
            { x: 880, y: 100, w: 560, h: 560 },
          ],
        },
      ),
    ).toBe("- 1:1 方形");
    expect(
      stripServerGenerationTaskClaims("两张主视觉同样是方形 560 像素。", {
        internalPositions: [{ x: 880, y: 100, w: 560, h: 560 }],
      }),
    ).toBe("两张主视觉同样是方形。");
    expect(
      stripServerGenerationTaskClaims("下方还有另一张约 320px 的产品渲染图。", {
        internalPositions: [{ x: 1900, y: 760, w: 320, h: 320 }],
      }),
    ).toBe("下方还有另一张产品渲染图。");
    expect(requestsExactCanvasDimensions("请告诉我这张图的尺寸是多少")).toBe(true);
    expect(requestsExactCanvasDimensions("其他尺寸保持不变")).toBe(false);
  });

  it("removes known coordinate pairs before punctuation splitting", () => {
    const boundary = {
      internalPositions: [
        { x: 640, y: 80, w: 420, h: 1278 },
        { x: 1120, y: 100, w: 560, h: 560 },
        { x: 1720, y: 100, w: 560, h: 560 },
        { x: 240, y: 200, w: 560, h: 560 },
        { x: 920, y: 200, w: 560, h: 560 },
      ],
    };
    const overview = stripServerGenerationTaskClaims(
      [
        "**1. 脚本 / 定义卡（shape: 文字 640,80，420×1278）**",
        "**2. 产品主视觉图（中，1120,100，560×560）**",
        "**3. 包装货架图（右，1720,100，560×560）**",
      ].join("\n"),
      boundary,
    );

    expect(overview).toContain("文字定义卡");
    expect(overview).toContain("产品主视觉图");
    expect(overview).toContain("包装货架图");
    expect(overview).not.toMatch(/(?:脚本|shape\s*:|640,80|1120,100|1720,100|\d+×\d+)/i);
    expect(
      stripServerGenerationTaskClaims("产品图移到左边 240,200，包装图移到右边 920,200。", boundary),
    ).toBe("产品图移到左边，包装图移到右边。");
  });

  it("drops unsafe geometry clauses without leaving broken sentences", () => {
    const boundary = {
      internalPositions: [
        { x: 100, y: 60, w: 560, h: 560 },
        { x: 640, y: 80, w: 420, h: 1278 },
        { x: 890, y: 60, w: 560, h: 560 },
      ],
    };
    const cleaned = stripServerGenerationTaskClaims(
      [
        "当前最影响阅读顺序的问题：文字说明横插在两图之间。",
        "具体看坐标：文字块宽 420，落在 x=640–1060，而产品图右缘到 x=660、包装图左缘从 x=890 开始——也就是说文字盖住了两张图。",
        "只要把文字移到两张图下方就能恢复阅读顺序，唯一代价是超出当前视口底部约 300px。",
        "文字说明为 420 宽、1278 高的竖长条，顶部只留 40px 间距，因此不该再上移。",
      ].join("\n"),
      boundary,
    );

    expect(cleaned).toContain("文字说明横插在两图之间");
    expect(cleaned).toContain("也就是说文字盖住了两张图");
    expect(cleaned).toContain("只要把文字移到两张图下方就能恢复阅读顺序");
    expect(cleaned).not.toMatch(
      /(?:具体看坐标|宽 420|420 宽|1278 高|40px|x=|300px|视口底部|落在\s*[–-])/,
    );
    expect(
      stripServerGenerationTaskClaims(
        "两张图整体横向范围是 340–1540，中线约在 940。\n文字卡中心约在 910，整体明显偏左。",
        boundary,
      ),
    ).toBe("整体明显偏左。");
    expect(
      stripServerGenerationTaskClaims(
        "产品图位于左列（158 至 208 之间的像素范围），包装图位于右列，说明卡宽 1240。说明卡中心 = 940。",
        {
          internalPositions: [{ x: 320, y: 840, w: 1240, h: 191 }],
        },
      ),
    ).toBe("包装图位于右列");
  });

  it("strips post-action dimensions from the latest verified canvas", () => {
    const boundary = buildAgentVisibleTextBoundary(
      {
        shapes: [
          { id: "shape:product", type: "image", x: 600, y: 120, w: 380, h: 380 },
          { id: "shape:note", type: "script", x: 600, y: 560, w: 880, h: 500 },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
      "整理成一页简洁的评审版。",
    );

    expect(
      stripServerGenerationTaskClaims(
        "三块内容对齐成同宽的一栏（宽 880，左右图各 380，间距 120），整体居中。",
        boundary,
      ),
    ).toBe("整体居中。");
  });

  it("drops unrequested alignment embellishments only after a successful position action", () => {
    const canvas = {
      shapes: [
        { id: "shape:product", type: "image", x: 640, y: 80, w: 560, h: 560 },
        { id: "shape:packaging", type: "image", x: 1240, y: 80, w: 560, h: 560 },
        { id: "shape:note", type: "script", x: 580, y: 700, w: 1380, h: 191 },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
    };
    const successfulArrange = [
      {
        tool: { toolUseId: "tool-arrange", name: "arrange_shapes", input: {} },
        status: {
          toolCallId: "tool-arrange",
          toolName: "arrange_shapes",
          status: "success" as const,
          mutatesCanvas: true,
        },
        resultText: "",
      },
    ];
    const boundary = buildAgentVisibleTextBoundary(
      canvas,
      "整理成一页简洁的评审版。",
      successfulArrange,
    );

    expect(boundary.verifiedCompletionText).toBe("已整理指定画布元素；文字和图片内容保持不变。");
    expect(
      stripServerGenerationTaskClaims(
        "整体呈上排两图 + 下方说明，边缘对齐、无重叠。左图起始 x=640，两图间距 40，文字卡与图片水平对齐。需要再微调随时说。",
        boundary,
      ),
    ).toBe("整体呈上排两图 + 下方说明，需要再微调随时说。");
    expect(stripServerGenerationTaskClaims("定义说明卡：居中在最上方。", boundary)).toBe(
      "定义说明卡：在最上方。",
    );
    expect(
      buildAgentVisibleTextBoundary(canvas, "请把三张图水平对齐并居中。", successfulArrange)
        .suppressUnrequestedAlignmentClaims,
    ).toBe(false);
    expect(
      buildAgentVisibleTextBoundary(canvas, "请把三张图水平对齐并居中。", successfulArrange)
        .verifiedCompletionText,
    ).toBe("已整理指定画布元素；文字和图片内容保持不变。");
    expect(
      buildAgentVisibleTextBoundary(canvas, "整理画布。", [
        ...successfulArrange,
        {
          tool: {
            toolUseId: "tool-move",
            name: "move_shape",
            input: { shapeId: "shape:note", x: 400, y: 200 },
          },
          status: {
            toolCallId: "tool-move",
            toolName: "move_shape",
            status: "error" as const,
            mutatesCanvas: true,
          },
          resultText: "",
        },
      ]).verifiedCompletionText,
    ).toBeUndefined();
    expect(
      buildAgentVisibleTextBoundary(canvas, "只告诉我一个位置问题。")
        .suppressUnrequestedAlignmentClaims,
    ).toBe(false);
  });

  it("uses verified completion text for position-only mutations", async () => {
    const boundary = buildAgentVisibleTextBoundary(
      {
        shapes: [{ id: "shape:note", type: "script", x: 400, y: 720, w: 1340, h: 191 }],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
      "把文字说明上移。",
      [
        {
          tool: {
            toolUseId: "tool-move",
            name: "move_shape",
            input: { shapeId: "shape:note", x: 400, y: 200 },
          },
          status: {
            toolCallId: "tool-move",
            toolName: "move_shape",
            status: "success",
            mutatesCanvas: true,
          },
          resultText: "",
        },
      ],
    );
    const result = await streamFinalText(
      "<message>已对齐，而且所有间距都没有改变。</message>",
      { aborted: false, writeSSE: () => Promise.resolve() },
      boundary,
    );

    expect(result.messageTexts).toEqual(["已移动文字卡片；其尺寸和内容保持不变，其他图形未改动。"]);
  });

  it("uses verified completion text for other successful canvas mutations", async () => {
    const boundary = buildAgentVisibleTextBoundary(
      {
        shapes: [
          {
            id: "shape:note",
            type: "script",
            x: 0,
            y: 0,
            w: 400,
            h: 300,
            props: { content: "夏季限定\n正文" },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
      "把夏季限定改为初秋限定。",
      [
        {
          tool: {
            toolUseId: "tool-update",
            name: "update_script",
            input: { shapeId: "shape:note", content: "初秋限定\n正文" },
          },
          status: {
            toolCallId: "tool-update",
            toolName: "update_script",
            status: "success",
            mutatesCanvas: true,
          },
          resultText: "",
        },
      ],
    );
    const result = await streamFinalText(
      "<message>我先读取这张文字卡片。</message>",
      { aborted: false, writeSSE: () => Promise.resolve() },
      boundary,
    );

    expect(result.messageTexts).toEqual([
      "已将文字卡片中的「夏季」改为「初秋」，其余内容保持不变。",
    ]);
  });

  it("names a verified single selection without exposing its shape ID", async () => {
    const boundary = buildAgentVisibleTextBoundary(
      {
        shapes: [
          {
            id: "shape:old-reference",
            type: "image",
            x: 1900,
            y: 760,
            w: 320,
            h: 320,
            props: { supersededByShapeId: "shape:product" },
          },
          { id: "shape:product", type: "image", x: 640, y: 80, w: 560, h: 560 },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
      "只选中右下角旧参考图。",
      [
        {
          tool: {
            toolUseId: "tool-select",
            name: "select_shape",
            input: { shapeIds: ["shape:old-reference"] },
          },
          status: {
            toolCallId: "tool-select",
            toolName: "select_shape",
            status: "success",
            mutatesCanvas: true,
          },
          resultText: "",
        },
      ],
    );
    const result = await streamFinalText(
      "<message>元素已选中。</message>",
      { aborted: false, writeSSE: () => Promise.resolve() },
      boundary,
    );

    expect(result.messageTexts).toEqual(["已仅选中旧参考图；画布内容未改动。"]);
  });

  it("reports verified append and delete effects without trusting model prose", () => {
    const canvas = {
      shapes: [
        {
          id: "shape:note",
          type: "script",
          x: 0,
          y: 0,
          w: 400,
          h: 300,
          props: { content: "原有内容" },
        },
        { id: "shape:image", type: "image", x: 500, y: 0, w: 560, h: 560 },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
    };
    const append = buildAgentVisibleTextBoundary(canvas, "在末尾追加交付检查。", [
      {
        tool: {
          toolUseId: "tool-append",
          name: "update_script",
          input: { shapeId: "shape:note", mode: "append", content: "交付检查" },
        },
        status: {
          toolCallId: "tool-append",
          toolName: "update_script",
          status: "success",
          mutatesCanvas: true,
        },
        resultText: "",
      },
    ]);
    expect(append.verifiedCompletionText).toBe(
      "已在文字卡片末尾追加「交付检查」，前面的内容保持不变。",
    );
  });

  it("removes unrequested movement distances and internal shape-type labels", () => {
    expect(
      stripServerGenerationTaskClaims(
        "文字说明（脚本）与图片之间空了约 60px；把它上移大概 40–60px 就能衔接。",
        {
          internalPositions: [
            { x: 100, y: 120, w: 560, h: 560 },
            { x: 100, y: 740, w: 1180, h: 300 },
          ],
        },
      ),
    ).toBe("文字说明与图片之间空隙偏大；把它上移一些就能衔接。");
    expect(stripServerGenerationTaskClaims("文字定义（脚本卡片）", {})).toBe(
      "文字定义（文字卡片）",
    );
    expect(
      stripServerGenerationTaskClaims(
        "中间约 120px 的空隙让眼睛往下跳一格，读图和读文阶段被打断。",
        {
          internalPositions: [
            { x: 400, y: 220, w: 560, h: 560 },
            { x: 400, y: 900, w: 1220, h: 163 },
          ],
        },
      ),
    ).toBe("中间空隙偏大让眼睛往下跳一格，读图和读文阶段被打断。");
    expect(
      stripServerGenerationTaskClaims("文字卡中心向左偏了约 110px，导致阅读顺序不稳。", {
        internalPositions: [{ x: 580, y: 700, w: 1380, h: 191 }],
      }),
    ).toBe("文字卡中心向左偏了一些，导致阅读顺序不稳。");
  });

  it("keeps a complete sentence when removing before-and-after coordinates", () => {
    expect(
      stripServerGenerationTaskClaims(
        "已修好：文字说明已从 y=740 上移到 y=700，紧贴左右两图的下缘。",
        {
          internalPositions: [
            { x: 100, y: 740, w: 1180, h: 300 },
            { x: 100, y: 700, w: 1180, h: 300 },
          ],
        },
      ),
    ).toBe("已修好：文字说明已上移，紧贴左右两图的下缘。");
    expect(
      stripServerGenerationTaskClaims(
        "脚本目前整体横跨两张图（x400–1620），如果放顶部，建议保持和图像列对齐。",
        {
          internalPositions: [{ x: 400, y: 900, w: 1220, h: 163 }],
        },
      ),
    ).toBe("如果放顶部，建议保持和图像列对齐。");
  });
});
