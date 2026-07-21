import { strict as assert } from "node:assert";
import { describe, test } from "node:test";
import type { EditTextLabRunResponse, EditTextLabSample, OcrRegion } from "@repo/shared";
import { EDIT_TEXT_LAB_SAMPLE_IDS } from "@repo/shared";
import { editTextLab as enEditTextLab } from "../../locales/en/edit-text-lab";
import { editTextLab as zhEditTextLab } from "../../locales/zh-CN/edit-text-lab";
import {
  EDIT_TEXT_LAB_STORAGE_KEY,
  appendAttempt,
  clearEditTextLabSession,
  createEmptyEditTextLabState,
  createRunAttempt,
  createSkippedAttempt,
  findGroundTruthMatch,
  getSummaryAttempt,
  loadEditTextLabState,
  normalizeEditText,
  recordReview,
  saveEditTextLabState,
  selectSummaryAttempt,
  serializeEditTextLabJson,
  serializeEditTextLabMarkdown,
} from "./edit-text-lab-state";
import type { EditTextLabReview, EditTextLabState } from "./edit-text-lab-types";

const sample = {
  sampleId: "wellness-packaging",
  titleKey: "editTextLab:samples.wellness-packaging.title",
  scenarioKey: "editTextLab:samples.wellness-packaging.scenario",
  expectedRegion: {
    text: "CALM SERUM",
    bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.1 },
    polygon: [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.6, y: 0.5 },
      { x: 0.4, y: 0.5 },
    ],
  },
} as EditTextLabSample;

const region = (overrides: Partial<OcrRegion> = {}): OcrRegion => ({
  id: "ocr-0",
  providerIndex: 0,
  text: "CALM SERUM",
  confidence: null,
  bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.1 },
  polygon: [
    { x: 0.4, y: 0.4 },
    { x: 0.6, y: 0.4 },
    { x: 0.6, y: 0.5 },
    { x: 0.4, y: 0.5 },
  ],
  ...overrides,
});

const run = (status: "succeeded" | "failed" = "succeeded"): EditTextLabRunResponse =>
  ({
    sampleId: sample.sampleId,
    recognitionId: "recognition-1",
    sourceUrl: "https://cdn.example/source.png",
    sourceSha256: "a".repeat(64),
    dimensions: { width: 1024, height: 1024 },
    sourceText: "CALM SERUM",
    replacementText: "GLOW SERUM",
    expectedReplacementText: "GLOW SERUM",
    groundTruthRegionIou: 0.9,
    polygon: sample.expectedRegion.polygon,
    recognition: {
      recognitionId: "recognition-1",
      status: "succeeded",
      sampleId: sample.sampleId,
      sourceUrl: "https://cdn.example/source.png",
      sourceSha256: "a".repeat(64),
      dimensions: { width: 1024, height: 1024 },
      providerRequestId: "ocr-request-1",
      durationMs: 120,
      regions: [region()],
      errorCode: null,
    },
    providerRequestIds: {
      recognition: "ocr-request-1",
      edit: status === "succeeded" ? "edit-request-1" : null,
      verification: status === "succeeded" ? "verify-request-1" : null,
    },
    timings: {
      ocrMs: 120,
      maskMs: status === "succeeded" ? 10 : null,
      editMs: status === "succeeded" ? 200 : null,
      compositeMs: status === "succeeded" ? 20 : null,
      verificationMs: status === "succeeded" ? 30 : null,
      totalMs: status === "succeeded" ? 380 : 120,
    },
    status,
    errorCode: status === "failed" ? "EDIT_FAILED" : null,
    ...(status === "failed" ? { errorStage: "edit" as const } : {}),
    artifacts:
      status === "succeeded"
        ? {
            maskUrl: "https://cdn.example/mask.png",
            maskSha256: "b".repeat(64),
            rawUrl: "https://cdn.example/raw.png",
            protectedUrl: "https://cdn.example/protected.png",
            differenceUrl: "https://cdn.example/difference.png",
          }
        : {
            maskUrl: null,
            maskSha256: null,
            rawUrl: null,
            protectedUrl: null,
            differenceUrl: null,
          },
    pixelMetrics:
      status === "succeeded"
        ? { outsideMaskChangedPixelCount: 0, outsideMaskChangedPercentage: 0 }
        : null,
    verification:
      status === "succeeded"
        ? {
            status: "succeeded",
            errorCode: null,
            postEditText: "GLOW SERUM",
            normalizedTextMatch: true,
            oldTextDetected: false,
            automaticPass: true,
          }
        : null,
  }) as EditTextLabRunResponse;

const review = (attemptId: string): EditTextLabReview => ({
  attemptId,
  replacementCorrect: true,
  oldTextRemoved: true,
  styleRating: 4,
  layoutRating: 5,
  unrelatedUnchanged: true,
  decision: "pass",
  notes: "Looks consistent.",
});

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

function resolveLocaleKey(resources: Record<string, unknown>, key: string): unknown {
  const [namespace, path] = key.split(":");
  assert.equal(namespace, "editTextLab");
  return path.split(".").reduce<unknown>((value, segment) => {
    if (!value || typeof value !== "object") return undefined;
    return (value as Record<string, unknown>)[segment];
  }, resources);
}

describe("Edit Text Lab state", () => {
  test("uses namespace-qualified sample keys that resolve in both locales", () => {
    for (const sampleId of EDIT_TEXT_LAB_SAMPLE_IDS) {
      const titleKey = `editTextLab:samples.${sampleId}.title`;
      const scenarioKey = `editTextLab:samples.${sampleId}.scenario`;
      assert.equal(typeof resolveLocaleKey(enEditTextLab, titleKey), "string");
      assert.equal(typeof resolveLocaleKey(enEditTextLab, scenarioKey), "string");
      assert.equal(typeof resolveLocaleKey(zhEditTextLab, titleKey), "string");
      assert.equal(typeof resolveLocaleKey(zhEditTextLab, scenarioKey), "string");
    }
  });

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

    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, topmostCandidates)?.region.id,
      "provider-2",
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, exactCandidates)?.region.id,
      "provider-0",
    );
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
      findGroundTruthMatch(sample.expectedRegion, highestIoUCandidates)?.region.id,
      "provider-2",
    );
    assert.equal(
      findGroundTruthMatch(sample.expectedRegion, topmostCandidates.slice(1))?.region.id,
      "provider-1",
    );
  });

  test("appends immutable attempts and keeps retries distinct", () => {
    const initial = createEmptyEditTextLabState();
    const first = createRunAttempt(run(), {
      attemptId: "attempt-1",
      timestamp: "2026-07-21T01:00:00.000Z",
    });
    const second = createRunAttempt(run("failed"), {
      attemptId: "attempt-2",
      timestamp: "2026-07-21T02:00:00.000Z",
    });
    const withFirst = appendAttempt(initial, first);
    const withSecond = appendAttempt(withFirst, second);

    assert.equal(withFirst.attempts.length, 1);
    assert.deepEqual(
      withSecond.attempts.map((attempt) => attempt.attemptId),
      ["attempt-1", "attempt-2"],
    );
    assert.deepEqual(withFirst.attempts[0], first);
    assert.throws(() => appendAttempt(withSecond, { ...first }), /unique/i);
    assert.throws(
      () => appendAttempt(withSecond, { ...second, attemptId: "attempt-3" }),
      /timestamp/i,
    );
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
    state = selectSummaryAttempt(state, sample.sampleId, "missing");
    assert.equal(getSummaryAttempt(state, sample.sampleId)?.attemptId, "success");
  });

  test("binds human review to an existing attempt without changing the attempt", () => {
    const attempt = createRunAttempt(run(), {
      attemptId: "reviewed",
      timestamp: "2026-07-21T05:00:00.000Z",
    });
    const state = appendAttempt(createEmptyEditTextLabState(), attempt);
    const reviewed = recordReview(state, review(attempt.attemptId));

    assert.deepEqual(reviewed.attempts, state.attempts);
    assert.deepEqual(reviewed.reviews[attempt.attemptId], review(attempt.attemptId));
    assert.throws(() => recordReview(state, review("missing")), /attempt/i);
  });

  test("recovers malformed, old, or invalid localStorage values and saves only the exact key", () => {
    const storage = new MemoryStorage();
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, "not-json");
    assert.deepEqual(loadEditTextLabState(storage), createEmptyEditTextLabState());
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, JSON.stringify({ version: 0, attempts: [] }));
    assert.deepEqual(loadEditTextLabState(storage), createEmptyEditTextLabState());

    const state = createEmptyEditTextLabState();
    saveEditTextLabState(state, storage);
    assert.match(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY) ?? "", /"version": 1/);
    storage.setItem("berryon:dev:edit-text-lab:v0", "keep");
    clearEditTextLabSession(storage);
    assert.equal(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY), null);
    assert.equal(storage.getItem("berryon:dev:edit-text-lab:v0"), "keep");
  });

  test("exports every attempt and uses selected summary attempts in deterministic reports", () => {
    const first = createRunAttempt(run(), {
      attemptId: "attempt-a",
      timestamp: "2026-07-21T06:00:00.000Z",
    });
    const second = createRunAttempt(run("failed"), {
      attemptId: "attempt-b",
      timestamp: "2026-07-21T07:00:00.000Z",
    });
    let state: EditTextLabState = appendAttempt(
      appendAttempt(createEmptyEditTextLabState(), first),
      second,
    );
    state = recordReview(state, review(first.attemptId));
    state = selectSummaryAttempt(state, sample.sampleId, first.attemptId);

    const json = JSON.parse(serializeEditTextLabJson(state)) as {
      version: number;
      attempts: unknown[];
      selections: unknown;
    };
    const markdown = serializeEditTextLabMarkdown(state, (key) => key);

    assert.equal(json.version, 1);
    assert.equal(json.attempts.length, 2);
    assert.deepEqual(json.selections, { [sample.sampleId]: first.attemptId });
    assert.match(markdown, /attempt-a/);
    assert.doesNotMatch(markdown, /attempt-b/);
    assert.match(markdown, /succeeded/);
    assert.match(markdown, /IoU: 0\.900/);
    assert.match(markdown, /Style: 4\/5/);
    assert.match(markdown, /Layout: 5\/5/);
    assert.match(markdown, /Total latency: 380 ms/);
    assert.match(markdown, /Decision: pass/);
  });
});
