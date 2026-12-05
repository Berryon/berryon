import { describe, expect, it, vi } from "vitest";
import type { EmitActionContext, SSEStream } from "./emit-action";
import { emitToolAction } from "./emit-action";

describe("committed-constraint append execution", () => {
  it("allows a safe append without echoing application-owned constraints", async () => {
    const stream: SSEStream = { writeSSE: vi.fn() };
    const userMessage =
      "在品牌说明最后追加一份交付清单，只列包装印刷、电商裁切、社交平台适配三项，前面的品牌定义不要删。";
    const context = {
      toolResultTexts: [],
      enableCanvasHarness: true,
      canvasShapeIds: new Set(["shape:definition"]),
      userMessage,
      trustedUserText: userMessage,
      canvasContext: {
        shapes: [
          {
            id: "shape:definition",
            type: "script",
            x: 0,
            y: 0,
            w: 400,
            h: 600,
            props: {
              committedConstraints: {
                preserve: ["活力橙", "几何无衬线"],
                avoid: ["牛皮纸", "手写体"],
              },
            },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
      },
    } as unknown as EmitActionContext;

    const result = await emitToolAction(
      {
        toolUseId: "tool-safe-append",
        name: "update_script",
        input: {
          shapeId: "shape:definition",
          mode: "append",
          content: "\n交付清单\n- 包装印刷\n- 电商裁切\n- 社交平台适配",
        },
      },
      stream,
      context,
    );

    expect(result.status).toBe("dispatched");
    expect(context.toolResultTexts).toEqual([
      {
        toolCallId: "tool-safe-append",
        text: "Dispatched script update for shape shape:definition to the canvas client",
      },
    ]);
  });
});
