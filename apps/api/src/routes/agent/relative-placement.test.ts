import { describe, expect, it } from "vitest";
import type { EmitActionContext } from "./emit-action";
import { prepareToolAction } from "./emit-action";
import { resolveRelativeMoveInput } from "./relative-placement";

const shapes = [
  { id: "shape:product", type: "image", x: 640, y: 80, w: 640, h: 640 },
  { id: "shape:packaging", type: "image", x: 1360, y: 80, w: 640, h: 640 },
  { id: "shape:note", type: "script", x: 680, y: 800, w: 1280, h: 191 },
];

describe("relative canvas placement", () => {
  it("places one shape above a multi-shape group with the requested gap", () => {
    expect(
      resolveRelativeMoveInput(
        {
          shapeId: "shape:note",
          relative: {
            referenceShapeIds: ["shape:product", "shape:packaging"],
            side: "above",
            align: "center",
            gap: 80,
          },
        },
        shapes,
      ),
    ).toEqual({ shapeId: "shape:note", x: 680, y: -191 });
  });

  it("supports other dimensions, sides, and cross-axis alignment", () => {
    expect(
      resolveRelativeMoveInput(
        {
          shapeId: "note",
          relative: {
            referenceShapeIds: ["product", "packaging"],
            side: "left",
            align: "end",
            gap: 30,
          },
        },
        [
          { id: "shape:product", type: "image", x: 500, y: 200, w: 200, h: 300 },
          { id: "shape:packaging", type: "image", x: 720, y: 200, w: 180, h: 400 },
          { id: "shape:note", type: "script", x: 0, y: 0, w: 200, h: 100 },
        ],
      ),
    ).toEqual({ shapeId: "note", x: 270, y: 500 });
  });

  it("resolves relative model input before dispatch and no-op checks", async () => {
    const context = {
      toolResultTexts: [],
      canvasShapeIds: new Set(shapes.map((shape) => shape.id)),
      canvasContext: { shapes, selectedShapeIds: [] },
    } as unknown as EmitActionContext;

    const prepared = await prepareToolAction(
      {
        toolUseId: "tool-relative",
        name: "move_shape",
        input: {
          shapeId: "shape:note",
          relative: {
            referenceShapeIds: ["shape:product", "shape:packaging"],
            side: "above",
            align: "center",
            gap: 80,
          },
        },
      },
      context,
    );

    expect(prepared).toMatchObject({
      success: true,
      action: {
        tool: {
          input: { shapeId: "shape:note", x: 680, y: -191 },
        },
      },
    });
  });
});
