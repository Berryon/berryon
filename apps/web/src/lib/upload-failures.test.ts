import assert from "node:assert/strict";
import test from "node:test";
import {
  addUploadFailure,
  clearUploadFailures,
  createEmptyUploadFailures,
  selectRetryableUploadFailures,
} from "./upload-failures";

function file(name: string, size = 4, type = "image/png", lastModified = 1000) {
  return new File(["x".repeat(size)], name, { type, lastModified });
}

test("starts with no retryable files", () => {
  const state = createEmptyUploadFailures();
  assert.deepEqual(state.files, []);
  assert.deepEqual(selectRetryableUploadFailures(state, false), []);
});

test("collects failed files in first-seen order", () => {
  const first = file("first.png");
  const second = file("second.png");
  const state = addUploadFailure(addUploadFailure(createEmptyUploadFailures(), first), second);
  assert.deepEqual(state.files, [first, second]);
});

test("deduplicates by name, size, type and lastModified", () => {
  const original = file("same.png", 8);
  const state = addUploadFailure(createEmptyUploadFailures(), original);
  const duplicate = file("same.png", 8);
  assert.equal(addUploadFailure(state, duplicate), state);
  const differentSize = file("same.png", 9);
  assert.equal(addUploadFailure(state, differentSize).files.length, 2);
});

test("clear returns a fresh empty state", () => {
  const state = addUploadFailure(createEmptyUploadFailures(), file("one.png"));
  const cleared = clearUploadFailures();
  assert.deepEqual(cleared.files, []);
  assert.deepEqual(state.files.length, 1);
});

test("a blocked select returns no candidates", () => {
  const state = addUploadFailure(createEmptyUploadFailures(), file("one.png"));
  assert.deepEqual(selectRetryableUploadFailures(state, true), []);
  assert.deepEqual(selectRetryableUploadFailures(state, false), [...state.files]);
});

test("select returns a copy that does not mutate the state", () => {
  const state = addUploadFailure(createEmptyUploadFailures(), file("one.png"));
  const selected = selectRetryableUploadFailures(state, false);
  selected.push(file("injected.png"));
  assert.equal(state.files.length, 1);
  assert.equal(selected.length, 2);
});

test("addUploadFailure does not mutate the previous state", () => {
  const initial = createEmptyUploadFailures();
  const next = addUploadFailure(initial, file("one.png"));
  assert.deepEqual(initial.files, []);
  assert.equal(next.files.length, 1);
  assert.notEqual(next.files, initial.files);
});

test("keeps File instances as-is for retry", () => {
  const original = file("retry.png", 12, "image/webp");
  const state = addUploadFailure(createEmptyUploadFailures(), original);
  const [candidate] = selectRetryableUploadFailures(state, false);
  assert.equal(candidate, original);
});
