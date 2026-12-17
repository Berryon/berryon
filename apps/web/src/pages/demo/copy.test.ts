import assert from "node:assert/strict";
import test from "node:test";
import { demoCopy } from "./copy";

test("both demo languages describe local drafts, reset and the sign-in boundary", () => {
  const en = demoCopy(false);
  const zh = demoCopy(true);
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  assert.match(en.stored, /browser/);
  assert.match(zh.stored, /浏览器/);
  assert.match(en.promptHint, /Sign in/);
  assert.match(zh.promptHint, /登录/);
  assert.match(en.resetDescription, /imported files/);
  assert.match(zh.resetDescription, /导入素材/);
  assert.equal(zh.swatches.length, en.swatches.length);
});
