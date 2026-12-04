import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockupDecal, parseMockupDecals, serializeMockupDecals } from "./mockup-types";

describe("mockup-types", () => {
  it("creates a decal with physically sensible defaults", () => {
    const decal = createMockupDecal({ src: "https://img.berryon.ai/logo.png", name: "Logo" });
    assert.ok(decal.id.startsWith("decal-"));
    assert.equal(decal.src, "https://img.berryon.ai/logo.png");
    assert.equal(decal.name, "Logo");
    assert.equal(decal.x, 0.5);
    assert.equal(decal.y, 0.5);
    assert.equal(decal.rotation, 0);
    assert.equal(decal.blendMode, "realistic");
    assert.equal(decal.clipToSubject, true);
    assert.ok(decal.warpStrength > 0 && decal.warpStrength <= 1);
    assert.ok(decal.lightingStrength > 0 && decal.lightingStrength <= 1);
  });

  it("round-trips decal layers through JSON serialization", () => {
    const first = createMockupDecal({
      src: "https://img.berryon.ai/a.png",
      x: 0.42,
      y: 0.61,
      w: 0.3,
      h: 0.25,
    });
    const second = createMockupDecal({ src: "https://img.berryon.ai/b.png" });
    const serialized = serializeMockupDecals([first, second]);
    const parsed = parseMockupDecals(serialized);
    assert.equal(parsed.length, 2);
    assert.deepEqual(parsed[0], first);
    assert.deepEqual(parsed[1], second);
  });

  it("recovers safely from empty or malformed decalsJson", () => {
    assert.deepEqual(parseMockupDecals(""), []);
    assert.deepEqual(parseMockupDecals("{not-json"), []);
    assert.deepEqual(parseMockupDecals('{"not":"an-array"}'), []);
  });
});
