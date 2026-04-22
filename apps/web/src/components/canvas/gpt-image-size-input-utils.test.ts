import assert from "node:assert/strict";
import test from "node:test";
import {
  GPT2_PRESETS,
  roundTo16,
  scaleLockedHeight,
  scaleLockedWidth,
} from "./gpt-image-size-input-utils";

test("roundTo16: snaps to nearest multiple of 16, floor 16", () => {
  assert.equal(roundTo16(0), 16);
  assert.equal(roundTo16(8), 16);
  assert.equal(roundTo16(15), 16);
  assert.equal(roundTo16(16), 16);
  assert.equal(roundTo16(17), 16);
  assert.equal(roundTo16(24), 32);
  assert.equal(roundTo16(1024), 1024);
  assert.equal(roundTo16(1000), 1008);
});

test("scaleLockedHeight: given new W, produces H that preserves input aspect (rounded to 16)", () => {
  // current 1024x1024 (1:1), new W 1536 → new H = round16(1536 * 1024/1024) = 1536
  assert.equal(
    scaleLockedHeight({ currentWidth: 1024, currentHeight: 1024, newWidth: 1536 }),
    1536,
  );
  // current 1536x1024 (3:2), new W 2048 → new H = round16(2048 * 1024/1536) = round16(1365.33) = 1360
  assert.equal(
    scaleLockedHeight({ currentWidth: 1536, currentHeight: 1024, newWidth: 2048 }),
    1360,
  );
});

test("scaleLockedWidth: given new H, produces W that preserves input aspect (rounded to 16)", () => {
  // current 1024x1024 (1:1), new H 1536 → new W = 1536
  assert.equal(
    scaleLockedWidth({ currentWidth: 1024, currentHeight: 1024, newHeight: 1536 }),
    1536,
  );
  // current 1024x1536 (2:3), new H 1024 → new W = round16(1024 * 1024/1536) = 688 (round16(682.67))
  assert.equal(scaleLockedWidth({ currentWidth: 1024, currentHeight: 1536, newHeight: 1024 }), 688);
});

test("scaleLockedHeight: handles zero current width defensively", () => {
  // Division guard — if caller passes 0, return newWidth as-is (square fallback)
  assert.equal(scaleLockedHeight({ currentWidth: 0, currentHeight: 1024, newWidth: 1536 }), 1536);
});

test("GPT2_PRESETS: contains 7 entries with exact W/H values", () => {
  const expected: Array<{ label: string; width: number; height: number }> = [
    { label: "1:1", width: 1024, height: 1024 },
    { label: "3:2", width: 1536, height: 1024 },
    { label: "2:3", width: 1024, height: 1536 },
    { label: "4:3", width: 1280, height: 960 },
    { label: "3:4", width: 960, height: 1280 },
    { label: "16:9", width: 1536, height: 864 },
    { label: "9:16", width: 864, height: 1536 },
  ];
  assert.equal(GPT2_PRESETS.length, 7);
  for (const e of expected) {
    const found = GPT2_PRESETS.find((p) => p.label === e.label);
    assert.ok(found, `preset ${e.label} exists`);
    assert.equal(found!.width, e.width, `preset ${e.label} width`);
    assert.equal(found!.height, e.height, `preset ${e.label} height`);
  }
});
