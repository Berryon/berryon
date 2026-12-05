import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import { validateGptImage2Dimensions } from "@repo/shared";
import {
  GPT2_PRESETS,
  getGptPresetByLabel,
  isGptPresetActive,
  scaleLockedHeight,
  scaleLockedWidth,
  tryCommitDimension,
} from "./gpt-image-size-input-utils";

test("scaleLockedHeight: given new W, produces H that preserves input aspect without snapping", () => {
  assert.equal(
    scaleLockedHeight({ currentWidth: 1024, currentHeight: 1024, newWidth: 1000 }),
    1000,
  );
  assert.equal(
    scaleLockedHeight({ currentWidth: 1536, currentHeight: 1024, newWidth: 2048 }),
    1365.3333333333333,
  );
});

test("scaleLockedWidth: given new H, produces W that preserves input aspect without snapping", () => {
  assert.equal(
    scaleLockedWidth({ currentWidth: 1024, currentHeight: 1024, newHeight: 1000 }),
    1000,
  );
  assert.equal(
    scaleLockedWidth({ currentWidth: 1024, currentHeight: 1536, newHeight: 1024 }),
    682.6666666666666,
  );
});

test("scaleLockedHeight: handles zero current width defensively", () => {
  // Division guard — if caller passes 0, return newWidth as-is (square fallback)
  assert.equal(scaleLockedHeight({ currentWidth: 0, currentHeight: 1024, newWidth: 1536 }), 1536);
});

test("GPT2_PRESETS: contains standard entries with exact W/H values", () => {
  const expected: Array<{ label: string; ratio: string; width: number; height: number }> = [
    { label: "1:1", ratio: "1:1", width: 1024, height: 1024 },
    { label: "3:2", ratio: "3:2", width: 1536, height: 1024 },
    { label: "2:3", ratio: "2:3", width: 1024, height: 1536 },
    { label: "4:3", ratio: "4:3", width: 1280, height: 960 },
    { label: "3:4", ratio: "3:4", width: 960, height: 1280 },
    { label: "16:9", ratio: "16:9", width: 1536, height: 864 },
    { label: "9:16", ratio: "9:16", width: 864, height: 1536 },
  ];
  for (const e of expected) {
    const found = GPT2_PRESETS.find((p) => p.label === e.label);
    assert.ok(found, `preset ${e.label} exists`);
    assert.equal(found!.ratio, e.ratio, `preset ${e.label} ratio`);
    assert.equal(found!.width, e.width, `preset ${e.label} width`);
    assert.equal(found!.height, e.height, `preset ${e.label} height`);
  }
});

test("GPT2_PRESETS: includes quick 4K presets inside gpt-image-2 limits", () => {
  const expected: Array<{ label: string; ratio: string; width: number; height: number }> = [
    { label: "1:1 4K", ratio: "1:1", width: 2880, height: 2880 },
    { label: "3:2 4K", ratio: "3:2", width: 3504, height: 2336 },
    { label: "2:3 4K", ratio: "2:3", width: 2336, height: 3504 },
    { label: "16:9 4K", ratio: "16:9", width: 3840, height: 2160 },
    { label: "9:16 4K", ratio: "9:16", width: 2160, height: 3840 },
  ];

  for (const e of expected) {
    const found = GPT2_PRESETS.find((p) => p.label === e.label);
    assert.ok(found, `preset ${e.label} exists`);
    assert.equal(found!.ratio, e.ratio, `preset ${e.label} ratio`);
    assert.equal(found!.width, e.width, `preset ${e.label} width`);
    assert.equal(found!.height, e.height, `preset ${e.label} height`);
    assert.equal(validateGptImage2Dimensions(found!.width, found!.height), null);
  }
});

test("getGptPresetByLabel: returns a preset only for explicit preset labels", () => {
  assert.deepEqual(getGptPresetByLabel("1:1"), {
    label: "1:1",
    ratio: "1:1",
    width: 1024,
    height: 1024,
  });
  assert.deepEqual(getGptPresetByLabel("16:9 4K"), {
    label: "16:9 4K",
    ratio: "16:9",
    width: 3840,
    height: 2160,
  });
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
    assert.deepEqual(tryCommitDimension({ raw: "1024" }), { ok: true, value: 1024 });
  });

  it("rejects empty string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "" }), { ok: false });
  });

  it("rejects whitespace-only string", () => {
    assert.deepEqual(tryCommitDimension({ raw: "   " }), { ok: false });
  });

  it("commits zero so validation can show an error without reverting the field", () => {
    assert.deepEqual(tryCommitDimension({ raw: "0" }), { ok: true, value: 0 });
  });

  it("rejects non-finite values like NaN strings", () => {
    assert.deepEqual(tryCommitDimension({ raw: "abc" }), { ok: false });
  });

  it("commits negative values so validation can show an error without reverting the field", () => {
    assert.deepEqual(tryCommitDimension({ raw: "-1024" }), { ok: true, value: -1024 });
  });

  it("commits values above the max edge so validation can show an error", () => {
    assert.deepEqual(tryCommitDimension({ raw: "4096" }), { ok: true, value: 4096 });
  });

  it("commits non-multiples of 16 so validation can show an error", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1000" }), { ok: true, value: 1000 });
  });

  it("commits based on the candidate axis only", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1024" }), { ok: true, value: 1024 });
  });

  it("commits an axis value when the final pair can be valid, even if its square would be too small", () => {
    assert.deepEqual(tryCommitDimension({ raw: "768" }), { ok: true, value: 768 });
  });

  it("commits floats so validation can show an integer error", () => {
    assert.deepEqual(tryCommitDimension({ raw: "1024.5" }), { ok: true, value: 1024.5 });
  });
});
