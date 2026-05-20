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

test("serializeShapesForAgent includes typography props for design editing", () => {
  const shape = makeShape({
    id: "shape:typography",
    type: "typography",
    x: 12.4,
    y: 20.6,
    props: {
      text: "Launch Weekend",
      role: "headline",
      fontFamily: "serif-editorial",
      fontSize: 96,
      fontWeight: 800,
      textAlign: "center",
      color: "#f8f2e8",
      stroke: { enabled: true },
      shadow: { enabled: true },
      w: 640,
      h: 180,
    },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.deepEqual(serialized, {
    id: "shape:typography",
    type: "typography",
    x: 12,
    y: 21,
    w: 640,
    h: 180,
    props: {
      text: "Launch Weekend",
      role: "headline",
      fontFamily: "serif-editorial",
      fontSize: 96,
      fontWeight: 800,
      textAlign: "center",
      color: "#f8f2e8",
      hasStroke: true,
      hasShadow: true,
    },
  });
});

test("serializeShapesForAgent truncates long typography text", () => {
  const longText = "A".repeat(260);
  const shape = makeShape({
    id: "shape:long",
    type: "typography",
    props: { text: longText, w: 320, h: 120 },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.equal((serialized.props as { text: string }).text, `${"A".repeat(240)}…`);
});
