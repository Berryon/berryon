import assert from "node:assert/strict";
import test from "node:test";
import { canvasErrors as en } from "./en/canvas-errors.ts";
import { canvasErrors as zh } from "./zh-CN/canvas-errors.ts";

test("upload size and type rejection copy exists in both locales with the maxMb placeholder", () => {
  for (const locale of [en, zh]) {
    assert.match(locale.uploadFileTooLargeMax, /\{\{maxMb\}\}/);
    assert.ok(locale.uploadFileTooLargeMax.length > 0);
    assert.ok(locale.uploadUnsupportedType.length > 0);
  }
  assert.match(en.uploadFileTooLargeMax, /File is too large/);
  assert.match(zh.uploadFileTooLargeMax, /文件过大/);
});
