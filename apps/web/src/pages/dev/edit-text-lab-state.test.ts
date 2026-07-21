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
  deserializeEditTextLabState,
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

const run = (
  status: "succeeded" | "failed" = "succeeded",
  sampleId: EditTextLabSample["sampleId"] = sample.sampleId,
): EditTextLabRunResponse =>
  ({
    sampleId,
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
      sampleId,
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

const review = (
  attemptId: string,
  overrides: Partial<EditTextLabReview> = {},
): EditTextLabReview => ({
  replacementCorrect: true,
  oldTextRemoved: true,
  styleRating: 4,
  layoutRating: 5,
  unrelatedUnchanged: true,
  decision: "pass",
  notes: "Looks consistent.",
  ...overrides,
  attemptId,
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

function translateLocale(
  resources: Record<string, unknown>,
  key: string,
  options: Record<string, string | number> = {},
): string {
  const template = resolveLocaleKey(resources, key);
  if (typeof template !== "string") throw new Error(`missing locale key: ${key}`);
  return template.replace(/\{\{(\w+)\}\}/g, (_match: string, name: string) =>
    String(options[name]),
  );
}

const reportExportKeys = [
  ...EDIT_TEXT_LAB_SAMPLE_IDS.flatMap((id) =>
    ["title", "scenario"].map((key) => `editTextLab:samples.${id}.${key}`),
  ),
  ..."title schemaVersion noAttempt attemptId timestamp none notAvailable durationValue pixelCountValue percentageValue"
    .split(" ")
    .map((key) => `editTextLab:report.${key}`),
  ...["status", "error", "iou"].map((key) => `editTextLab:summary.${key}`),
  ..."ocrLatency editLatency totalLatency changedPixels changedPercentage exactTextMatch oldTextDetected automaticPass"
    .split(" ")
    .map((key) => `editTextLab:metrics.${key}`),
  ..."replacementCorrect oldTextRemoved styleRating layoutRating unrelatedUnchanged decision notes rating yes no pass fail"
    .split(" ")
    .map((key) => `editTextLab:review.${key}`),
  ...["succeeded", "failed", "skipped"].map((key) => `editTextLab:status.${key}`),
  ..."OCR_REVIEW_REQUIRED INVALID_REGION EDIT_FAILED OUTPUT_SIZE_MISMATCH PIXEL_GUARD_FAILED ARTIFACT_UPLOAD_FAILED OCR_VERIFICATION_FAILED"
    .split(" ")
    .map((key) => `editTextLab:errors.${key}`),
];

describe("Edit Text Lab state", () => {
  test("uses namespace-qualified sample keys that resolve in both locales", () => {
    for (const key of reportExportKeys) {
      assert.equal(typeof resolveLocaleKey(enEditTextLab, key), "string", key);
      assert.equal(typeof resolveLocaleKey(zhEditTextLab, key), "string", key);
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
      timestamp: first.timestamp,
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
    assert.equal(
      deserializeEditTextLabState(serializeEditTextLabJson(withSecond)).attempts.length,
      2,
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
    assert.throws(() => selectSummaryAttempt(state, sample.sampleId, "missing"), /attempt/i);
    const other = createSkippedAttempt("commerce-price", "2026-07-21T05:00:00.000Z", "review");
    state = appendAttempt(state, other);
    assert.throws(() => selectSummaryAttempt(state, sample.sampleId, other.attemptId), /sample/i);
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

  test("rejects persisted run attempts whose local and run statuses disagree", () => {
    const attempt = createRunAttempt(run(), {
      attemptId: "status-mismatch",
      timestamp: "2026-07-21T05:30:00.000Z",
    });
    const raw = JSON.stringify({
      ...createEmptyEditTextLabState(),
      attempts: [{ ...attempt, status: "failed" }],
    });

    assert.deepEqual(deserializeEditTextLabState(raw), createEmptyEditTextLabState());
  });

  test("drops dangling and cross-sample selections while preserving valid session data", () => {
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

  test("exports every attempt and fully localizes selected summary reports", () => {
    const first = createRunAttempt(run(), {
      attemptId: "attempt-a",
      timestamp: "2026-07-21T06:00:00.000Z",
    });
    const second = createRunAttempt(run("failed", "summer-concert-poster"), {
      attemptId: "attempt-b",
      timestamp: "2026-07-21T07:00:00.000Z",
    });
    const third = createSkippedAttempt("commerce-price", "2026-07-21T08:00:00.000Z", "review");
    let state: EditTextLabState = appendAttempt(
      appendAttempt(appendAttempt(createEmptyEditTextLabState(), first), second),
      third,
    );
    state = recordReview(state, review(first.attemptId, { oldTextRemoved: false }));
    state = selectSummaryAttempt(state, sample.sampleId, first.attemptId);

    const json = JSON.parse(serializeEditTextLabJson(state)) as {
      version: number;
      attempts: unknown[];
      selections: unknown;
    };
    const english = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(enEditTextLab, key, options),
    );
    const chinese = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(zhEditTextLab, key, options),
    );

    assert.equal(json.version, 1);
    assert.equal(json.attempts.length, 3);
    assert.deepEqual(json.selections, { [sample.sampleId]: first.attemptId });
    assert.match(english, /Edit Text Lab report/);
    assert.match(english, /Ground-truth IoU: 0\.900/);
    assert.match(chinese, /编辑文字实验室报告/);
    assert.match(chinese, /状态: 成功/);
    assert.match(chinese, /错误: 编辑请求失败。/);
    assert.match(chinese, /OCR 延迟: 120 毫秒/);
    assert.match(chinese, /变化像素: 0 个像素/);
    assert.match(chinese, /替换文字精确匹配: 是/);
    assert.match(chinese, /检测到旧文字: 否/);
    assert.match(chinese, /旧文字已完全移除: 否/);
    assert.match(chinese, /字体与风格一致性: 4 \/ 5/);
    assert.match(chinese, /总体判断: 通过/);
    assert.match(chinese, /状态: 已跳过/);
    assert.match(chinese, /错误: 没有 OCR 候选同时满足精确文字和区域阈值。/);
    assert.match(chinese, /状态: 尚无运行/);
    assert.match(chinese, /不适用/);
    assert.doesNotMatch(chinese, /Edit Text Lab Report|Schema version|Status:|Total latency/);
  });

  test("exports a localized verification error for a completed run", () => {
    const verificationFailure = {
      ...run(),
      verification: {
        status: "failed",
        errorCode: "OCR_VERIFICATION_FAILED",
        postEditText: null,
        normalizedTextMatch: null,
        oldTextDetected: null,
        automaticPass: false,
      },
    } as EditTextLabRunResponse;
    const state = appendAttempt(
      createEmptyEditTextLabState(),
      createRunAttempt(verificationFailure),
    );
    const markdown = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(zhEditTextLab, key, options),
    );

    assert.match(markdown, /错误: 编辑后的 OCR 无法验证替换结果。/);
    assert.match(markdown, /自动通过: 否/);
  });
});
