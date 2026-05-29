import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLShape } from "tldraw";
import { serializeShapesForAgent } from "./serialize-shapes";

function makeEditor(shapes: TLShape[]): Editor {
  return {
    getCurrentPageShapes: () => shapes,
    getShapeGeometry: (shape: TLShape) => ({
      bounds: {
        w: Number((shape.props as { w?: number }).w ?? 100),
        h: Number((shape.props as { h?: number }).h ?? 50),
      },
    }),
  } as unknown as Editor;
}

function makeShape(input: {
  id: string;
  type: string;
  x?: number;
  y?: number;
  props?: Record<string, unknown>;
}): TLShape {
  return {
    id: input.id,
    type: input.type,
    x: input.x ?? 0,
    y: input.y ?? 0,
    props: input.props ?? {},
  } as unknown as TLShape;
}

test("serializeShapesForAgent includes native text props", () => {
  const shape = makeShape({
    id: "shape:text",
    type: "text",
    x: 12.4,
    y: 20.6,
    props: {
      text: "Launch Weekend",
      w: 640,
      h: 180,
    },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.deepEqual(serialized, {
    id: "shape:text",
    type: "text",
    x: 12,
    y: 21,
    w: 640,
    h: 180,
    props: { text: "Launch Weekend" },
  });
});

test("serializeShapesForAgent does not expose removed typography props", () => {
  const shape = makeShape({
    id: "shape:typography",
    type: "typography",
    props: { text: "Legacy title", fontSize: 96, w: 320, h: 120 },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.equal(serialized.type, "typography");
  assert.equal(serialized.props, undefined);
});
