import { strict as assert } from "node:assert";
import { describe, test } from "node:test";
import {
  appendAttempt,
  createEmptyEditTextLabState,
  createRunAttempt,
  createSkippedAttempt,
  findGroundTruthMatch,
  getSummaryAttempt,
  normalizeEditText,
  recordReview,
  selectSummaryAttempt,
  validateEditTextLabState,
} from "./edit-text-lab-state";
import { region, review, run, sample } from "./edit-text-lab-test-utils";
import type { EditTextLabAttempt, EditTextLabState } from "./edit-text-lab-types";

describe("Edit Text Lab state", () => {
  test("normalizes text with NFC, whitespace collapse, and trim only", () => {
    assert.equal(normalizeEditText("  Cafe\u0301\n  $49\tNOW  "), "Café $49 NOW");
    assert.equal(normalizeEditText("calm serum"), "calm serum");
    assert.equal(normalizeEditText("A, 1!"), "A, 1!");
  });

  test("requires exact normalized source text and IoU at least 0.5", () => {
    assert.equal(findGroundTruthMatch(sample.expectedRegion, [region()])?.iou, 1);
    assert.ok(
      (findGroundTruthMatch(sample.expectedRegion, [
        region({ text: "CALM  SERUM", bbox: { x: 0.5, y: 0.4, width: 0.1, height: 0.1 } }),
      ])?.iou ?? 0) >=
        0.5 - Number.EPSILON * 8,
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, [
        region({ text: "CALM SERUM", bbox: { x: 0.6, y: 0.4, width: 0.1, height: 0.1 } }),
      ]),
      null,
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, [region({ text: "calm serum" })]),
      null,
    );
  });

  test("uses deterministic IoU, y, x, normalized label, and provider order", () => {
    const topmostCandidates = [
      region({
        id: "provider-2",
        providerIndex: 2,
        bbox: { x: 0.4, y: 0.35, width: 0.2, height: 0.2 },
      }),
      region({
        id: "provider-1",
        providerIndex: 1,
        bbox: { x: 0.5, y: 0.4, width: 0.1, height: 0.1 },
        text: "CALM  SERUM",
      }),
    ];
    const exactCandidates = [
      region({ id: "provider-2", providerIndex: 2 }),
      region({ id: "provider-0", providerIndex: 0 }),
    ];
    const highestIoUCandidates = [
      region({
        id: "provider-2",
        providerIndex: 2,
        bbox: { x: 0.4, y: 0.35, width: 0.2, height: 0.2 },
      }),
      region({
        id: "provider-0",
        providerIndex: 0,
        bbox: { x: 0.5, y: 0.4, width: 0.1, height: 0.1 },
      }),
    ];

    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, topmostCandidates)?.region.id,
      "provider-2",
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, exactCandidates)?.region.id,
      "provider-0",
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, highestIoUCandidates)?.region.id,
      "provider-2",
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, topmostCandidates.slice(1))?.region.id,
      "provider-1",
    );
  });

  test("appends immutable attempts and keeps same-timestamp retries distinct", () => {
    const first = createRunAttempt(run(), {
      attemptId: "attempt-1",
      timestamp: "2026-07-21T01:00:00.000Z",
    });
    const second = createRunAttempt(run("failed"), {
      attemptId: "attempt-2",
      timestamp: first.timestamp,
    });
    const withFirst = appendAttempt(createEmptyEditTextLabState(), first);
    const withSecond = appendAttempt(withFirst, second);

    assert.equal(withFirst.attempts.length, 1);
    assert.deepEqual(
      withSecond.attempts.map((attempt) => attempt.attemptId),
      ["attempt-1", "attempt-2"],
    );
    assert.deepEqual(withFirst.attempts[0], first);
    assert.throws(() => appendAttempt(withSecond, { ...first }), /unique/i);
  });

  test("stores a deep plain-data snapshot when appending an attempt", () => {
    const attempt = createRunAttempt(run(), {
      attemptId: "mutable-attempt",
      timestamp: "2026-07-21T01:30:00.000Z",
    });
    const state = appendAttempt(createEmptyEditTextLabState(), attempt);

    attempt.timestamp = "2026-07-22T01:30:00.000Z";
    if (!attempt.run) throw new Error("expected run attempt");
    attempt.run.timings.totalMs = 999;
    attempt.run.recognition.regions[0].text = "MUTATED";

    assert.equal(state.attempts[0].timestamp, "2026-07-21T01:30:00.000Z");
    assert.equal(state.attempts[0].run?.timings.totalMs, 380);
    assert.equal(state.attempts[0].run?.recognition.regions[0].text, "CALM SERUM");
    assert.notEqual(state.attempts[0], attempt);
  });

  test("models a frontend-only batch review skip", () => {
    const attempt = createSkippedAttempt(
      "commerce-price",
      "2026-07-21T03:00:00.000Z",
      "No exact OCR match",
    );

    assert.equal(attempt.status, "skipped");
    assert.equal(attempt.skip?.errorCode, "OCR_REVIEW_REQUIRED");
    assert.equal(attempt.run, null);
  });

  test("selects the valid evaluator choice, then latest success, then latest failure or skip", () => {
    const failed = createRunAttempt(run("failed"), {
      attemptId: "failed",
      timestamp: "2026-07-21T03:00:00.000Z",
    });
    const skipped = createSkippedAttempt(sample.sampleId, "2026-07-21T04:00:00.000Z", "review");
    const success = createRunAttempt(run(), {
      attemptId: "success",
      timestamp: "2026-07-21T02:00:00.000Z",
    });
    let state = appendAttempt(
      appendAttempt(appendAttempt(createEmptyEditTextLabState(), failed), skipped),
      success,
    );

    assert.equal(getSummaryAttempt(state, sample.sampleId)?.attemptId, "success");
    state = selectSummaryAttempt(state, sample.sampleId, skipped.attemptId);
    assert.equal(getSummaryAttempt(state, sample.sampleId)?.attemptId, skipped.attemptId);
    assert.throws(() => selectSummaryAttempt(state, sample.sampleId, "missing"), /attempt/i);
    const other = createSkippedAttempt("commerce-price", "2026-07-21T05:00:00.000Z", "review");
    state = appendAttempt(state, other);
    assert.throws(() => selectSummaryAttempt(state, sample.sampleId, other.attemptId), /sample/i);
  });

  test("orders equivalent offset timestamps by append order", () => {
    const offset = createRunAttempt(run(), {
      attemptId: "offset-time",
      timestamp: "2026-07-21T08:00:00.000+08:00",
    });
    const utc = createRunAttempt(run(), {
      attemptId: "utc-time",
      timestamp: "2026-07-21T00:00:00.000Z",
    });
    const state = appendAttempt(appendAttempt(createEmptyEditTextLabState(), offset), utc);

    assert.equal(getSummaryAttempt(state, sample.sampleId)?.attemptId, utc.attemptId);
  });

  test("binds reviews only to existing run attempts", () => {
    const attempt = createRunAttempt(run(), {
      attemptId: "reviewed",
      timestamp: "2026-07-21T05:00:00.000Z",
    });
    const state = appendAttempt(createEmptyEditTextLabState(), attempt);
    const reviewed = recordReview(state, review(attempt.attemptId));
    const skipped = createSkippedAttempt("commerce-price", undefined, "review", "skipped-review");
    const withSkip = appendAttempt(state, skipped);

    assert.deepEqual(reviewed.attempts, state.attempts);
    assert.deepEqual(reviewed.reviews[attempt.attemptId], review(attempt.attemptId));
    assert.throws(() => recordReview(state, review("missing")), /attempt/i);
    assert.throws(() => recordReview(withSkip, review(skipped.attemptId)), /run/i);
  });

  test("validates IDs, run identity, review bindings, and selections", () => {
    const attempt = createRunAttempt(run(), {
      attemptId: "valid-attempt",
      timestamp: "2026-07-21T05:35:00.000Z",
    });
    const valid = appendAttempt(createEmptyEditTextLabState(), attempt);
    const invalidId = { ...attempt, attemptId: "" } as EditTextLabAttempt;
    const statusMismatch = {
      ...valid,
      attempts: [{ ...attempt, status: "failed" }],
    } as EditTextLabState;
    const invalidReview = {
      ...valid,
      reviews: { missing: review("missing") },
    } as EditTextLabState;
    const invalidSelection = {
      ...valid,
      selections: { [sample.sampleId]: "missing" },
    } as EditTextLabState;

    assert.doesNotThrow(() => validateEditTextLabState(valid));
    assert.throws(() => appendAttempt(createEmptyEditTextLabState(), invalidId), /attempt/i);
    assert.throws(() => validateEditTextLabState(statusMismatch), /status/i);
    assert.throws(() => validateEditTextLabState(invalidReview), /review/i);
    assert.throws(() => validateEditTextLabState(invalidSelection), /selection/i);
    assert.throws(
      () => appendAttempt(invalidReview, createSkippedAttempt("commerce-price")),
      /review/i,
    );
  });
});
