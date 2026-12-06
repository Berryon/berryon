import { describe, expect, it, vi } from "vitest";
import type { EmitActionContext } from "./emit-action";
import { prepareToolAction } from "./emit-action";
import { acceptOutput } from "./output-review.test-helpers";
import { buildAgentTools } from "./tools";

vi.mock("../../db", () => ({ db: {} }));

describe("trusted tool grounding", () => {
  it("does not expose application-owned constraint echoes in model tool schemas", async () => {
    const tools = await buildAgentTools({ includeV2CanvasTools: true });
    for (const name of ["generate_image", "generate_video", "update_script"]) {
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool?.inputSchema.properties).not.toHaveProperty("constraintAcknowledgement");
    }
  });

  it("leaves identity selection to the design Agent", async () => {
    const userMessage = "按当前品牌定义做一张零售包装图。";
    const context = {
      toolResultTexts: [],
      userMessage,
      trustedUserText: userMessage,
      reviewOutput: acceptOutput,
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
              committedIdentity: "辣姐 Hot Sis",
              committedConstraints: {
                preserve: ["冷白", "几何无衬线"],
                avoid: ["牛皮纸", "手写体"],
              },
            },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
      },
    } as unknown as EmitActionContext;

    const result = await prepareToolAction(
      {
        toolUseId: "tool-grounded-generation",
        name: "generate_image",
        input: {
          prompt: "Create a cold-white retail package with clean geometric typography.",
          artifactIntent: "retail packaging hero",
        },
      },
      context,
      new Set(["generate_image"]),
      true,
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.action.tool.input).toMatchObject({
      prompt: "Create a cold-white retail package with clean geometric typography.",
      artifactIntent: "retail packaging hero",
    });
    expect(result.action.tool.input).not.toHaveProperty("constraintAcknowledgement");
  });
});
