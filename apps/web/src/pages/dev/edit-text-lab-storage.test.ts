import { strict as assert } from "node:assert";
import { describe, test } from "node:test";
import {
  appendAttempt,
  createEmptyEditTextLabState,
  createRunAttempt,
  createSkippedAttempt,
} from "./edit-text-lab-state";
import {
  EDIT_TEXT_LAB_STORAGE_KEY,
  clearEditTextLabSession,
  deserializeEditTextLabState,
  loadEditTextLabState,
  saveEditTextLabState,
} from "./edit-text-lab-storage";
import { MemoryStorage, review, run, sample } from "./edit-text-lab-test-utils";
import type { EditTextLabState } from "./edit-text-lab-types";

describe("Edit Text Lab storage", () => {
  test("recovers malformed or old values and clears only the exact versioned key", () => {
    const storage = new MemoryStorage();
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, "not-json");
    assert.deepEqual(loadEditTextLabState(storage), createEmptyEditTextLabState());
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, JSON.stringify({ version: 0, attempts: [] }));
    assert.deepEqual(loadEditTextLabState(storage), createEmptyEditTextLabState());

    saveEditTextLabState(createEmptyEditTextLabState(), storage);
    assert.match(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY) ?? "", /"version": 1/);
    storage.setItem("berryon:dev:edit-text-lab:v0", "keep");
    clearEditTextLabSession(storage);
    assert.equal(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY), null);
    assert.equal(storage.getItem("berryon:dev:edit-text-lab:v0"), "keep");
  });

  test("restores same-timestamp attempts and rejects run status mismatches", () => {
    const first = createRunAttempt(run(), {
      attemptId: "same-time-1",
      timestamp: "2026-07-21T05:30:00.000Z",
    });
    const second = createRunAttempt(run("failed"), {
      attemptId: "same-time-2",
      timestamp: first.timestamp,
    });
    const state = appendAttempt(appendAttempt(createEmptyEditTextLabState(), first), second);
    assert.equal(deserializeEditTextLabState(JSON.stringify(state)).attempts.length, 2);

    const malformed = JSON.stringify({
      ...state,
      attempts: [{ ...first, status: "failed" }],
    });
    assert.deepEqual(deserializeEditTextLabState(malformed), createEmptyEditTextLabState());
  });

  test("rejects persisted reviews bound to batch skips", () => {
    const skipped = createSkippedAttempt(
      "commerce-price",
      "2026-07-21T05:35:00.000Z",
      "Manual review required",
      "skipped-review",
    );
    const state = appendAttempt(createEmptyEditTextLabState(), skipped);
    const malformed = JSON.stringify({
      ...state,
      reviews: { [skipped.attemptId]: review(skipped.attemptId) },
    });

    assert.deepEqual(deserializeEditTextLabState(malformed), createEmptyEditTextLabState());
  });

  test("drops dangling and cross-sample selections while preserving valid data", () => {
    const first = createRunAttempt(run(), {
      attemptId: "valid-selection",
      timestamp: "2026-07-21T05:40:00.000Z",
    });
    const second = createSkippedAttempt("commerce-price", "2026-07-21T05:41:00.000Z", "review");
    const stored = {
      ...appendAttempt(appendAttempt(createEmptyEditTextLabState(), first), second),
      reviews: { [first.attemptId]: review(first.attemptId) },
      selections: {
        [sample.sampleId]: first.attemptId,
        "summer-concert-poster": "missing",
        "cafe-menu": second.attemptId,
      },
    };

    const restored = deserializeEditTextLabState(JSON.stringify(stored));
    assert.equal(restored.attempts.length, 2);
    assert.deepEqual(restored.reviews, stored.reviews);
    assert.deepEqual(restored.selections, { [sample.sampleId]: first.attemptId });
  });

  test("validates state before saving", () => {
    const attempt = createRunAttempt(run(), { attemptId: "save-validation" });
    const valid = appendAttempt(createEmptyEditTextLabState(), attempt);
    const invalid = {
      ...valid,
      selections: { [sample.sampleId]: "missing" },
    } as EditTextLabState;
    const storage = new MemoryStorage();

    assert.throws(() => saveEditTextLabState(invalid, storage), /selection/i);
    assert.equal(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY), null);
  });
});
