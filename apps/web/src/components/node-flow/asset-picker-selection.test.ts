import assert from "node:assert/strict";
import test from "node:test";
import { createAssetPickerSelection } from "./asset-picker-selection.ts";

const scope = {
  open: true,
  ownerId: "alice",
  selectionKey: "project:reference",
  disabled: false,
};

test("an upload survives same-target rerenders and selects only once", () => {
  const selection = createAssetPickerSelection();
  const started = selection.sync(scope);
  assert.equal(selection.sync({ ...scope }), started);
  assert.equal(selection.claim(started), true);
  assert.equal(selection.claim(started), false);
});

test("closing or changing target/account cannot apply a late upload", () => {
  for (const changed of [
    { ...scope, open: false },
    { ...scope, selectionKey: "project:another-reference" },
    { ...scope, selectionKey: "another-project:reference" },
    { ...scope, ownerId: "bob" },
    { ...scope, ownerId: null },
  ]) {
    const selection = createAssetPickerSelection();
    const started = selection.sync(scope);
    selection.sync(changed);
    const reopened = selection.sync(scope);
    assert.notEqual(reopened, started);
    assert.equal(selection.claim(started), false);
    assert.equal(selection.claim(reopened), true);
  }
});

test("immediate dismissal and the live editing lock block late selection", () => {
  const selection = createAssetPickerSelection();
  const dismissed = selection.sync(scope);
  selection.close();
  assert.equal(selection.claim(dismissed), false);
  const started = selection.sync(scope);
  assert.equal(selection.sync({ ...scope, disabled: true }), started);
  assert.equal(selection.claim(started), false);
  selection.sync(scope);
  assert.equal(selection.claim(started), true);
});
