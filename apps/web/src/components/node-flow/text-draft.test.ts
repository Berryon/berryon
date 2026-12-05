import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowTextDraft } from "./text-draft";

test("rejected commit preserves draft and accepted baseline until an explicit successful retry", () => {
  const draft = createNodeFlowTextDraft("old");
  draft.edit("new\n\nparagraph");
  assert.equal(
    draft.commit(() => false, false),
    "rejected",
  );
  assert.deepEqual(draft.read(), {
    text: "new\n\nparagraph",
    dirty: true,
    composing: false,
    tooLong: false,
  });
  assert.equal(
    draft.commit(() => {
      throw new Error("disabled cannot commit");
    }, true),
    "rejected",
  );
  assert.equal(
    draft.commit((text) => text === "new\n\nparagraph", false),
    "saved",
  );
  assert.equal(draft.read().dirty, false);
});

test("UTF16 limit includes paragraph separators and surrogate pairs without truncating input", () => {
  const draft = createNodeFlowTextDraft("");
  draft.edit(`${"x".repeat(11_998)}😀`);
  assert.equal(draft.read().text.length, 12_000);
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
  const tooLong = `${draft.read().text}\n\n`;
  draft.edit(tooLong);
  assert.equal(
    draft.commit(() => {
      throw new Error("oversized text cannot commit");
    }, false),
    "tooLong",
  );
  assert.equal(draft.read().text, tooLong);
  assert.equal(draft.read().dirty, true);
  draft.edit("corrected");
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
});

test("composition blocks save and close even when clean; completed oversized IME remains editable", () => {
  const draft = createNodeFlowTextDraft("initial");
  draft.setComposing(true);
  assert.equal(
    draft.commit(() => {
      throw new Error("IME cannot commit");
    }, false),
    "composing",
  );
  draft.edit("中".repeat(12_001));
  assert.equal(
    draft.commit(() => true, false),
    "composing",
  );
  draft.setComposing(false);
  assert.equal(
    draft.commit(() => true, false),
    "tooLong",
  );
  assert.equal(draft.read().text.length, 12_001);
  draft.edit("完成");
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
  assert.equal(
    draft.commit(() => {
      throw new Error("clean close cannot rewrite text");
    }, false),
    "clean",
  );
});
