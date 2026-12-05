import type { EDIT_TEXT_LAB_SAMPLE_IDS, EditTextLabRunResponse } from "@repo/shared";

export const EDIT_TEXT_LAB_STATE_VERSION = 1 as const;
export const EDIT_TEXT_LAB_STORAGE_KEY = "berryon:dev:edit-text-lab:v1" as const;
export type EditTextLabSampleId = (typeof EDIT_TEXT_LAB_SAMPLE_IDS)[number];

export type EditTextLabAttemptStatus = "succeeded" | "failed" | "skipped";
export type EditTextLabAttemptKind = "run" | "batch-skip";
export type EditTextLabReviewDecision = "pass" | "fail";
export type EditTextLabRating = 1 | 2 | 3 | 4 | 5;

export type EditTextLabSkip = {
  errorCode: "OCR_REVIEW_REQUIRED";
  reason: string;
};

export type EditTextLabAttempt = {
  attemptId: string;
  timestamp: string;
  sampleId: EditTextLabSampleId;
  kind: EditTextLabAttemptKind;
  status: EditTextLabAttemptStatus;
  run: EditTextLabRunResponse | null;
  skip: EditTextLabSkip | null;
};

export type EditTextLabReview = {
  attemptId: string;
  replacementCorrect: boolean;
  oldTextRemoved: boolean;
  styleRating: EditTextLabRating;
  layoutRating: EditTextLabRating;
  unrelatedUnchanged: boolean;
  decision: EditTextLabReviewDecision;
  notes?: string;
};

export type EditTextLabState = {
  version: typeof EDIT_TEXT_LAB_STATE_VERSION;
  attempts: EditTextLabAttempt[];
  reviews: Record<string, EditTextLabReview>;
  selections: Partial<Record<EditTextLabSampleId, string>>;
};

export type EditTextLabAttemptOptions = {
  attemptId?: string;
  timestamp?: string;
};

export type EditTextLabMatch = {
  region: import("@repo/shared").OcrRegion;
  iou: number;
};

export type EditTextLabStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;
