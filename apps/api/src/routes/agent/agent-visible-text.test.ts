import { describe, expect, it } from "vitest";
import { buildAgentVisibleTextBoundary, streamFinalText } from "./mastra-runtime-result";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

describe("agent visible text", () => {
  it("removes internal identifiers without rewriting useful canvas semantics", () => {
    const boundary = {
      internalShapeIds: ["shape:FGwmAQ4UCuZsL3bNJ913t"],
    };

    expect(
      stripServerGenerationTaskClaims(
        "产品图编号为 FGwmAQ4...，图上被标记为 superseded。",
        boundary,
      ),
    ).toBe("产品图编号为 该元素，图上被标记为 已被替代。");
    expect(stripServerGenerationTaskClaims("文字定义（脚本卡片）", boundary)).toBe(
      "文字定义（文字卡片）",
    );
  });

  it("never drops semantic content because the same clause contains canvas geometry", () => {
    const cleaned = stripServerGenerationTaskClaims(
      "4. 另外画布索引里还列有一张 320×320 的小图（位于右下、约 1900, 760 处），但这张是当前产品主视觉图的被替代版本，在可见画布上属于历史迭代项。",
    );

    expect(cleaned).toContain("另外画布索引里还列有一张 320×320 的小图");
    expect(cleaned).toContain("被替代版本");
    expect(cleaned).toContain("历史迭代项");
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

  it("uses verified completion text for a successful text update", async () => {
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

    expect(result.messageTexts).toEqual(["已仅选中指定图片；画布内容未改动。"]);
  });

  it("reports a verified append without trusting model prose", () => {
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
            props: { content: "原有内容" },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1600, h: 1000 },
      },
      "在末尾追加交付检查。",
      [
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
      ],
    );

    expect(boundary.verifiedCompletionText).toBe(
      "已在文字卡片末尾追加「交付检查」，前面的内容保持不变。",
    );
  });
});
