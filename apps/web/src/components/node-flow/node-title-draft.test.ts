import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowTitleDraft } from "./node-title-draft";

test("edits remain local until blur, and clearing restores the last committed title", () => {
  const draft = createNodeFlowTitleDraft("Text");
  const writes: string[] = [];
  const save = (value: string) => {
    writes.push(value);
    return true;
  };
  draft.focus();
  draft.edit("中间标题");
  assert.equal(draft.read().dirty, true);
  assert.deepEqual(writes, []);
  draft.edit("");
  assert.equal(draft.blur(save, false), "empty");
  assert.equal(draft.read().value, "Text");
  assert.equal(draft.read().dirty, false);
  assert.deepEqual(writes, []);
});

test("whitespace is not trimmed and valid titles beyond 120 remain complete", () => {
  for (const value of ["   ", " x ", "长".repeat(121), "x".repeat(200)]) {
    const draft = createNodeFlowTitleDraft("Text");
    draft.edit(value);
    assert.equal(
      draft.blur((next) => next === value, false),
      "saved",
    );
    assert.deepEqual(draft.read(), {
      value,
      dirty: false,
      composing: false,
      tooLong: false,
      rejected: false,
    });
  }
});

test("over-limit input stays intact and cannot submit until corrected", () => {
  const draft = createNodeFlowTitleDraft("Text");
  draft.edit(`${"x".repeat(199)}😀`);
  assert.equal(draft.read().value.length, 201);
  assert.equal(
    draft.blur(() => {
      throw new Error("oversized title cannot commit");
    }, false),
    "tooLong",
  );
  assert.equal(draft.read().dirty, true);
  assert.equal(draft.read().value.length, 201);
  draft.focus();
  draft.edit("corrected");
  assert.equal(
    draft.blur(() => true, false),
    "saved",
  );
});

test("native blur then deselection cannot repeat a rejected save; reentry permits retry", () => {
  const draft = createNodeFlowTitleDraft("Text");
  let attempts = 0;
  draft.focus();
  draft.edit("Pending");
  const reject = () => {
    attempts++;
    return false;
  };
  assert.equal(draft.blur(reject, false), "rejected");
  assert.equal(draft.blur(reject, false), "rejected");
  assert.equal(attempts, 1);
  draft.sync("Text");
  assert.equal(draft.read().value, "Pending");
  draft.focus();
  assert.equal(
    draft.blur(() => {
      attempts++;
      return true;
    }, false),
    "saved",
  );
  assert.equal(attempts, 2);
  assert.equal(draft.read().dirty, false);
});

test("locked title preserves the draft, and clean external changes synchronize", () => {
  const draft = createNodeFlowTitleDraft("Text");
  draft.sync("Renamed elsewhere");
  assert.equal(draft.read().value, "Renamed elsewhere");
  draft.edit("Local draft");
  assert.equal(
    draft.blur(() => {
      throw new Error("locked title cannot commit");
    }, true),
    "rejected",
  );
  draft.sync("Renamed elsewhere");
  assert.equal(draft.read().value, "Local draft");
  draft.focus();
  assert.equal(
    draft.blur(() => true, false),
    "saved",
  );
});

test("composition defers blur until final text and does not truncate the draft", () => {
  const draft = createNodeFlowTitleDraft("Text");
  draft.focus();
  draft.setComposing(true);
  draft.edit("中");
  assert.equal(
    draft.blur(() => {
      throw new Error("IME cannot commit");
    }, false),
    "composing",
  );
  draft.edit("中文");
  assert.equal(draft.setComposing(false), true);
  assert.equal(
    draft.blur((value) => value === "中文", false),
    "saved",
  );
});

test("clean composition protects navigation before an edit and releases only after pending blur settles", () => {
  const draft = createNodeFlowTitleDraft("Text");
  draft.focus();
  draft.setComposing(true);
  assert.equal(draft.read().dirty, true);
  assert.equal(draft.read().composing, true);
  assert.equal(
    draft.blur(() => {
      throw new Error("preedit cannot commit");
    }, false),
    "composing",
  );
  assert.equal(draft.read().dirty, true);
  draft.edit("Text");
  assert.equal(draft.setComposing(false), true);
  assert.equal(
    draft.blur(() => {
      throw new Error("unchanged final text cannot rewrite the title");
    }, false),
    "clean",
  );
  assert.equal(draft.read().composing, false);
  assert.equal(draft.read().dirty, false);
});

test("external title sync cannot overwrite active preedit or its final local draft", () => {
  const draft = createNodeFlowTitleDraft("Text");
  draft.setComposing(true);
  draft.sync("External");
  assert.equal(draft.read().value, "Text");
  draft.edit("中文");
  draft.setComposing(false);
  draft.sync("External");
  assert.equal(draft.read().value, "中文");
  assert.equal(draft.read().dirty, true);
});

test("cancel restores the accepted title and makes the next blur a clean no-op", () => {
  const draft = createNodeFlowTitleDraft("Original");
  draft.focus();
  draft.edit("Discarded");
  assert.equal(draft.read().dirty, true);
  draft.cancel();
  const afterCancel = draft.read();
  assert.equal(afterCancel.value, "Original");
  assert.equal(afterCancel.dirty, false);
  assert.equal(afterCancel.rejected, false);
  let saves = 0;
  assert.equal(
    draft.blur(() => {
      saves += 1;
      return true;
    }, false),
    "clean",
  );
  assert.equal(saves, 0);
});

test("cancel during composition clears the pending blur retry", () => {
  const draft = createNodeFlowTitleDraft("Original");
  draft.focus();
  draft.setComposing(true);
  draft.edit("Composing draft");
  assert.equal(
    draft.blur(() => true, false),
    "composing",
  );
  draft.cancel();
  assert.equal(draft.setComposing(false), false);
  assert.equal(draft.read().value, "Original");
});
