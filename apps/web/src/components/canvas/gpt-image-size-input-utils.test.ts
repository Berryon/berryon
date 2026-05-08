import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import {
  GPT2_PRESETS,
  getGptPresetByLabel,
  isGptPresetActive,
  roundTo16,
  scaleLockedHeight,
  scaleLockedWidth,
  tryCommitDimension,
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

test("getGptPresetByLabel: returns a preset only for explicit preset labels", () => {
  assert.deepEqual(getGptPresetByLabel("1:1"), { label: "1:1", width: 1024, height: 1024 });
  assert.equal(getGptPresetByLabel("1024:1024"), null);
  assert.equal(getGptPresetByLabel(undefined), null);
});

test("isGptPresetActive: active state is selected-label driven, not dimension driven", () => {
  assert.equal(isGptPresetActive("1:1", "1:1"), true);
  assert.equal(isGptPresetActive(null, "1:1"), false);
  assert.equal(isGptPresetActive("3:2", "1:1"), false);
});

describe("tryCommitDimension", () => {
  it("commits a valid integer string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1024", partner: 1024 }), { ok: true, value: 1024 });
  });

  it("rejects empty string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "", partner: 1024 }), { ok: false });
  });

  it("rejects whitespace-only string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "   ", partner: 1024 }), { ok: false });
  });

  it("rejects zero", () => {
    assert.deepEqual(tryCommitDimension({ raw: "0", partner: 1024 }), { ok: false });
  });

  it("rejects non-finite values like NaN strings", () => {
    assert.deepEqual(tryCommitDimension({ raw: "abc", partner: 1024 }), { ok: false });
  });

  it("rejects values that fail validateGptImage2Dimensions (4096 > 3840)", () => {
    assert.deepEqual(tryCommitDimension({ raw: "4096", partner: 1024 }), { ok: false });
  });

  it("rejects non-multiple-of-16", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1000", partner: 1024 }), { ok: false });
  });

  it("commits when partner currently violates max-edge but candidate alone is fine", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1024", partner: 4096 }), { ok: true, value: 1024 });
  });

  it("rejects dimensions that fail validateGptImage2Dimensions minPixels (16x16)", () => {
    assert.deepEqual(tryCommitDimension({ raw: "16", partner: 1024 }), { ok: false });
  });

  it("rejects non-integer float string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1024.5", partner: 1024 }), { ok: false });
  });
});
