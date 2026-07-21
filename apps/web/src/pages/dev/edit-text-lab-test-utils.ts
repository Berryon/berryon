import type { EditTextLabRunResponse, EditTextLabSample, OcrRegion } from "@repo/shared";
import { EDIT_TEXT_LAB_SAMPLE_IDS } from "@repo/shared";
import { editTextLab as enEditTextLab } from "../../locales/en/edit-text-lab";
import { editTextLab as zhEditTextLab } from "../../locales/zh-CN/edit-text-lab";
import type { EditTextLabReview } from "./edit-text-lab-types";

export { enEditTextLab, zhEditTextLab };

export const sample = {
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

export const region = (overrides: Partial<OcrRegion> = {}): OcrRegion => ({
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

export const run = (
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

export const review = (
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

export class MemoryStorage {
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

export function resolveLocaleKey(resources: Record<string, unknown>, key: string): unknown {
  const [namespace, path] = key.split(":");
  if (namespace !== "editTextLab") return undefined;
  return path.split(".").reduce<unknown>((value, segment) => {
    if (!value || typeof value !== "object") return undefined;
    return (value as Record<string, unknown>)[segment];
  }, resources);
}

export function translateLocale(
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

export const reportExportKeys = [
  ...EDIT_TEXT_LAB_SAMPLE_IDS.flatMap((id) =>
    ["title", "scenario"].map((key) => `editTextLab:samples.${id}.${key}`),
  ),
  ..."title schemaVersion noAttempt attemptId timestamp skipReason none notAvailable durationValue pixelCountValue percentageValue"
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
