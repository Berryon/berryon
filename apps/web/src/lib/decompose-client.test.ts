import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickTopSubjectLayer, sortLayersForCreation } from "./decompose-layer-utils";

const fullBbox = { x: 0, y: 0, w: 1, h: 1 };
const layers = [
  { type: "subject" as const, r2Url: "s1", index: 2, bbox: fullBbox },
  { type: "background" as const, r2Url: "bg", index: 0, bbox: fullBbox },
  { type: "subject" as const, r2Url: "s0", index: 1, bbox: fullBbox },
];

describe("sortLayersForCreation", () => {
  it("orders background first, then subjects by index ascending", () => {
    const out = sortLayersForCreation(layers);
    assert.deepEqual(
      out.map((l) => l.r2Url),
      ["bg", "s0", "s1"],
    );
  });
});

describe("pickTopSubjectLayer", () => {
  it("returns the subject with the highest index", () => {
    const top = pickTopSubjectLayer(layers);
    assert.equal(top?.r2Url, "s1");
  });

  it("returns null when there is only a background", () => {
    const only = [layers[1]];
    assert.equal(pickTopSubjectLayer(only), null);
  });
});
