import assert from "node:assert/strict";
import test from "node:test";
import { createNormalMap } from "./normal-map";

const defaults = { strength: 1, blur: 0, invertX: false, invertY: false };
const grayscale = (values: number[]) =>
  new Uint8ClampedArray(values.flatMap((value) => [value, value, value, 255]));

test("flat height maps produce neutral normals", () => {
  const output = createNormalMap(grayscale([80, 80, 80, 80]), 2, 2, defaults);
  for (let index = 0; index < output.length; index += 4) {
    assert.deepEqual([...output.slice(index, index + 4)], [128, 128, 255, 255]);
  }
});

test("default normals use -Y; inverting Y matches Blender's +Y convention", () => {
  const horizontal = grayscale([0, 0, 255]);
  const regular = createNormalMap(horizontal, 3, 1, defaults);
  const inverted = createNormalMap(horizontal, 3, 1, { ...defaults, invertX: true });
  assert.ok(regular[4] < 128);
  assert.ok(inverted[4] > 128);
  const vertical = grayscale([0, 0, 255]);
  const verticalRegular = createNormalMap(vertical, 1, 3, defaults);
  const verticalInverted = createNormalMap(vertical, 1, 3, { ...defaults, invertY: true });
  assert.ok(verticalRegular[5] < 128);
  assert.ok(verticalInverted[5] > 128);
  assert.equal(verticalRegular[4], verticalInverted[4]);
  assert.equal(verticalRegular[6], verticalInverted[6]);
});

test("edge samples are clamped instead of reading outside the height map", () => {
  const output = createNormalMap(grayscale([0, 255]), 2, 1, defaults);
  assert.equal(output.length, 8);
  assert.ok(output[0] < 128 && output[4] < 128);
  assert.equal(output[3], 255);
  assert.equal(output[7], 255);
});
