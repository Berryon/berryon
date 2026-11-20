import { describe, expect, it } from "vitest";
import { editableVectorLayerSchema, roundedRectPath } from "./editable-layer";

describe("editable layer corner radii", () => {
  it("round-trips four radii in CSS order and accepts saved uniform layers", () => {
    const style = { kind: "vector", borderRadius: 3, borderRadiusCorners: [15, 8, 0, 4] };
    expect(editableVectorLayerSchema.parse(style)).toMatchObject(style);
    expect(editableVectorLayerSchema.parse({ kind: "vector", borderRadius: 3 })).not.toHaveProperty(
      "borderRadiusCorners",
    );
    for (const corners of [
      [0, 2, 0],
      [1, 2, 3, 4, 5],
      [0, -1, 0, 0],
      [4097, 0, 0, 0],
    ]) {
      expect(
        editableVectorLayerSchema.safeParse({ ...style, borderRadiusCorners: corners }).success,
      ).toBe(false);
    }
  });

  it("shrinks adjacent radii proportionally before insetting the stroke", () => {
    for (const inset of [0, 5]) {
      expect(roundedRectPath(100, 40, [80, 40, 0, 0], inset)).toBe(
        roundedRectPath(100, 40, [40, 20, 0, 0], inset),
      );
    }
    expect(roundedRectPath(40, 20, [15, 15, 0, 0])).not.toBe(
      roundedRectPath(40, 20, [0, 0, 15, 15]),
    );
  });
});
