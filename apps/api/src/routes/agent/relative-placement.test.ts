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

it("rejects a row spilling outside a delivery frame before either canvas tool dispatches", async () => {
  const frame = { id: "shape:delivery/pack", type: "frame", x: 460, y: 309, w: 584, h: 396 };
  const card = { id: `${frame.id}/content.3`, type: "image", x: 20, y: 208, w: 135, h: 168 };
  const cta = { ...card, id: `${frame.id}/cta.1` };
  const items = [frame, card, cta];
  const context = {
    toolResultTexts: [],
    canvasShapeIds: new Set(items.map((shape) => shape.id)),
    canvasContext: { shapes: items },
  } as unknown as EmitActionContext;
  const positions = [
    { shapeId: card.id, x: 601, y: 20 },
    { shapeId: cta.id, x: 789, y: 20 },
  ];
  for (const call of [
    { name: "arrange_shapes", input: { layout: "row", positions } },
    { name: "move_shape", input: positions[0]! },
  ]) {
    const prepared = await prepareToolAction({ ...call, toolUseId: "invalid-fit" }, context);
    expect(prepared).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_DELIVERY_FRAME_OVERFLOW" },
    });
  }
  const shrink = await prepareToolAction(
    {
      toolUseId: "shrink",
      name: "arrange_shapes",
      input: {
        layout: "free",
        positions: [{ shapeId: frame.id, x: frame.x, y: frame.y, w: 100, h: 100 }],
      },
    },
    context,
  );
  expect(shrink).toMatchObject({
    success: false,
    status: { errorCode: "MODEL_DELIVERY_FRAME_OVERFLOW" },
  });
  const wrapped = await prepareToolAction(
    {
      toolUseId: "wrapped",
      name: "arrange_shapes",
      input: {
        layout: "grid",
        positions: [
          { shapeId: card.id, x: 20, y: 209 },
          { shapeId: cta.id, x: 208, y: 209 },
        ],
      },
    },
    context,
  );
  expect(wrapped.success).toBe(true);
});
