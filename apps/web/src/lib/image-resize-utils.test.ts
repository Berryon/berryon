import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlow as nodeFlowEn } from "../locales/en/node-flow";
import { nodeFlow as nodeFlowZh } from "../locales/zh-CN/node-flow";
import {
  applyAspectRatio,
  clampImageSize,
  formatImageSize,
  getAspectLockedSize,
  getImageSizeIssue,
  parseImageSizeField,
  validateImageSize,
} from "./image-resize-utils";
import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageEditSize,
} from "./node-flow-image-edit-types";

const landscape: NodeFlowImageEditSize = { width: 1000, height: 500 };
const portrait: NodeFlowImageEditSize = { width: 800, height: 1200 };

test("frozen resize bounds match the image edit contract", () => {
  assert.equal(NODE_FLOW_IMAGE_EDIT_MIN_SIZE, 16);
  assert.equal(NODE_FLOW_IMAGE_EDIT_MAX_SIZE, 16384);
});

test("parseImageSizeField accepts whole numbers and rejects other text", () => {
  assert.equal(parseImageSizeField("1024"), 1024);
  assert.equal(parseImageSizeField("  1024  "), 1024);
  assert.equal(parseImageSizeField("0"), 0);
  assert.equal(parseImageSizeField(""), null);
  assert.equal(parseImageSizeField("   "), null);
  assert.equal(parseImageSizeField("12.5"), null);
  assert.equal(parseImageSizeField("-3"), null);
  assert.equal(parseImageSizeField("1e3"), null);
  assert.equal(parseImageSizeField("12px"), null);
  assert.equal(parseImageSizeField("99999999999999999999"), null);
});

test("getImageSizeIssue classifies missing, non-integer and range errors", () => {
  assert.equal(getImageSizeIssue(""), "missing");
  assert.equal(getImageSizeIssue("   "), "missing");
  assert.equal(getImageSizeIssue("12.5"), "not-integer");
  assert.equal(getImageSizeIssue("-16"), "not-integer");
  assert.equal(getImageSizeIssue("15"), "below-min");
  assert.equal(getImageSizeIssue("16"), null);
  assert.equal(getImageSizeIssue("1024"), null);
  assert.equal(getImageSizeIssue("16384"), null);
  assert.equal(getImageSizeIssue("16385"), "above-max");
  assert.equal(getImageSizeIssue("99999999999999999999"), "above-max");
});

test("validateImageSize returns normalized size or per-field issues", () => {
  assert.deepEqual(validateImageSize("16", "16384"), {
    ok: true,
    size: { width: 16, height: 16384 },
  });
  assert.deepEqual(validateImageSize(" 1024 ", "768"), {
    ok: true,
    size: { width: 1024, height: 768 },
  });
  assert.deepEqual(validateImageSize("", "768"), {
    ok: false,
    issues: { width: "missing" },
  });
  assert.deepEqual(validateImageSize("8", "20000"), {
    ok: false,
    issues: { width: "below-min", height: "above-max" },
  });
  assert.deepEqual(validateImageSize("12.5", "abc"), {
    ok: false,
    issues: { width: "not-integer", height: "not-integer" },
  });
});

test("clampImageSize rounds and clamps into the contract range", () => {
  assert.equal(clampImageSize(0), NODE_FLOW_IMAGE_EDIT_MIN_SIZE);
  assert.equal(clampImageSize(15), 16);
  assert.equal(clampImageSize(16), 16);
  assert.equal(clampImageSize(12.4), 16);
  assert.equal(clampImageSize(1024.6), 1025);
  assert.equal(clampImageSize(16384), 16384);
  assert.equal(clampImageSize(16385), 16384);
  assert.equal(clampImageSize(Number.NaN), 16);
  assert.equal(clampImageSize(Number.POSITIVE_INFINITY), 16);
});

test("applyAspectRatio derives whole non-zero dimensions from the source ratio", () => {
  assert.deepEqual(applyAspectRatio(landscape, "width", 2000), { width: 2000, height: 1000 });
  assert.deepEqual(applyAspectRatio(landscape, "width", 333), { width: 333, height: 167 });
  assert.deepEqual(applyAspectRatio(landscape, "height", 1000), { width: 2000, height: 1000 });
  assert.deepEqual(applyAspectRatio(portrait, "width", 400), { width: 400, height: 600 });
  assert.deepEqual(applyAspectRatio(portrait, "height", 300), { width: 200, height: 300 });
  assert.deepEqual(applyAspectRatio(landscape, "width", 0), { width: 1, height: 1 });
  assert.deepEqual(applyAspectRatio(landscape, "width", -40), { width: 1, height: 1 });
  assert.deepEqual(applyAspectRatio(landscape, "height", Number.NaN), landscape);
});

test("applyAspectRatio keeps working for malformed zero source sizes", () => {
  assert.deepEqual(applyAspectRatio({ width: 0, height: 0 }, "width", 100), {
    width: 100,
    height: 100,
  });
  assert.deepEqual(applyAspectRatio({ width: -10, height: 0 }, "height", 50), {
    width: 50,
    height: 50,
  });
});

test("getAspectLockedSize picks a usable anchor when the lock is re-enabled", () => {
  assert.deepEqual(getAspectLockedSize(landscape, { width: 500, height: null }), {
    width: 500,
    height: 250,
  });
  assert.deepEqual(getAspectLockedSize(landscape, { width: null, height: 250 }), {
    width: 500,
    height: 250,
  });
  assert.deepEqual(getAspectLockedSize(landscape, { width: 640, height: 480 }), {
    width: 640,
    height: 320,
  });
  assert.deepEqual(getAspectLockedSize(landscape, { width: null, height: null }), landscape);
});

test("formatImageSize renders a whole-pixel size label", () => {
  assert.equal(formatImageSize({ width: 1024, height: 768 }), "1024 × 768");
  assert.equal(formatImageSize({ width: 1000.6, height: 500.2 }), "1001 × 500");
});

test("resize dialog copy exists in both locales", () => {
  for (const locale of [nodeFlowEn, nodeFlowZh]) {
    for (const key of [
      "resizeTitle",
      "resizeHint",
      "width",
      "height",
      "lockAspect",
      "apply",
      "cancel",
      "processing",
      "retry",
      "resizeFailed",
      "invalidSize",
    ] as const) {
      assert.equal(typeof locale.imageTools[key], "string", key);
    }
    assert.match(locale.imageTools.invalidSize, /\{\{min\}\}/);
    assert.match(locale.imageTools.invalidSize, /\{\{max\}\}/);
  }
});
