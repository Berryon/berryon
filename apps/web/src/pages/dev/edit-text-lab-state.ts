import {
  type EditTextLabRunResponse,
  type EditTextLabSample,
  type OcrRegion,
  editTextLabRunResponseSchema,
  editTextLabSampleIdSchema,
} from "@repo/shared";
import {
  EDIT_TEXT_LAB_STATE_VERSION,
  type EditTextLabAttempt,
  type EditTextLabAttemptOptions,
  type EditTextLabMatch,
  type EditTextLabReview,
  type EditTextLabSampleId,
  type EditTextLabState,
} from "./edit-text-lab-types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function clonePlainData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createEmptyEditTextLabState(): EditTextLabState {
  return { version: EDIT_TEXT_LAB_STATE_VERSION, attempts: [], reviews: {}, selections: {} };
}

export function normalizeEditText(value: string): string {
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function bboxIntersectionOverUnion(
  left: EditTextLabSample["expectedRegion"]["bbox"],
  right: OcrRegion["bbox"],
): number {
  const intersectionLeft = Math.max(left.x, right.x);
  const intersectionTop = Math.max(left.y, right.y);
  const intersectionRight = Math.min(left.x + left.width, right.x + right.width);
  const intersectionBottom = Math.min(left.y + left.height, right.y + right.height);
  const intersectionWidth = Math.max(0, intersectionRight - intersectionLeft);
  const intersectionHeight = Math.max(0, intersectionBottom - intersectionTop);
  const intersectionArea = intersectionWidth * intersectionHeight;
  const unionArea = left.width * left.height + right.width * right.height - intersectionArea;
  return unionArea === 0 ? 0 : intersectionArea / unionArea;
}

function compareMatches(left: EditTextLabMatch, right: EditTextLabMatch): number {
  if (left.iou !== right.iou) return right.iou - left.iou;
  if (left.region.bbox.y !== right.region.bbox.y) {
    return left.region.bbox.y - right.region.bbox.y;
  }
  if (left.region.bbox.x !== right.region.bbox.x) {
    return left.region.bbox.x - right.region.bbox.x;
  }
  const leftText = normalizeEditText(left.region.text);
  const rightText = normalizeEditText(right.region.text);
  if (leftText !== rightText) return leftText < rightText ? -1 : 1;
  return left.region.providerIndex - right.region.providerIndex;
}

export function findGroundTruthMatch(
  expectedRegion: EditTextLabSample["expectedRegion"],
  regions: readonly OcrRegion[],
): EditTextLabMatch | null {
  const expectedText = normalizeEditText(expectedRegion.text);
  const matches = regions
    .map((region) => ({ region, iou: bboxIntersectionOverUnion(expectedRegion.bbox, region.bbox) }))
    .filter(
      (match) =>
        normalizeEditText(match.region.text) === expectedText &&
        match.iou >= 0.5 - Number.EPSILON * 8,
    )
    .sort(compareMatches);
  return matches[0] ?? null;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeAttemptMetadata(
  options: EditTextLabAttemptOptions,
): Required<EditTextLabAttemptOptions> {
  return {
    attemptId: options.attemptId ?? makeId(),
    timestamp: options.timestamp ?? new Date().toISOString(),
  };
}

function snapshotAttempt(value: unknown): EditTextLabAttempt {
  requireValue(isRecord(value), "Attempt must be a plain object");
  const attemptId = value.attemptId;
  const timestamp = value.timestamp;
  const parsedSampleId = editTextLabSampleIdSchema.safeParse(value.sampleId);
  requireValue(
    typeof attemptId === "string" && attemptId.trim().length > 0,
    "Attempt ID must be a non-empty string",
  );
  requireValue(
    typeof timestamp === "string" && !Number.isNaN(Date.parse(timestamp)),
    "Attempt timestamp must be valid",
  );
  requireValue(parsedSampleId.success, "Attempt sample ID must be valid");

  if (value.kind === "run") {
    requireValue(
      value.status === "succeeded" || value.status === "failed",
      "Run status is invalid",
    );
    requireValue(value.skip === null, "Run attempt cannot contain skip metadata");
    const parsedRun = editTextLabRunResponseSchema.safeParse(value.run);
    requireValue(parsedRun.success, "Run attempt payload is invalid");
    requireValue(parsedRun.data.sampleId === parsedSampleId.data, "Run sample identity mismatch");
    requireValue(parsedRun.data.status === value.status, "Run status identity mismatch");
    return clonePlainData({
      attemptId,
      timestamp,
      sampleId: parsedSampleId.data,
      kind: "run",
      status: value.status,
      run: parsedRun.data,
      skip: null,
    });
  }

  requireValue(value.kind === "batch-skip", "Attempt kind is invalid");
  requireValue(value.status === "skipped", "Batch skip status is invalid");
  requireValue(value.run === null, "Batch skip cannot contain a run payload");
  requireValue(isRecord(value.skip), "Batch skip metadata is required");
  requireValue(value.skip.errorCode === "OCR_REVIEW_REQUIRED", "Batch skip error code is invalid");
  requireValue(typeof value.skip.reason === "string", "Batch skip reason must be a string");
  return clonePlainData({
    attemptId,
    timestamp,
    sampleId: parsedSampleId.data,
    kind: "batch-skip",
    status: "skipped",
    run: null,
    skip: { errorCode: "OCR_REVIEW_REQUIRED", reason: value.skip.reason },
  });
}

function isRating(value: unknown): value is EditTextLabReview["styleRating"] {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

function snapshotReview(value: unknown): EditTextLabReview {
  requireValue(isRecord(value), "Review must be a plain object");
  requireValue(
    typeof value.attemptId === "string" && value.attemptId.trim().length > 0,
    "Review attempt ID must be a non-empty string",
  );
  requireValue(
    typeof value.replacementCorrect === "boolean",
    "Review replacement score is invalid",
  );
  requireValue(typeof value.oldTextRemoved === "boolean", "Review removal score is invalid");
  requireValue(isRating(value.styleRating), "Review style rating must be from 1 through 5");
  requireValue(isRating(value.layoutRating), "Review layout rating must be from 1 through 5");
  requireValue(typeof value.unrelatedUnchanged === "boolean", "Review isolation score is invalid");
  requireValue(
    value.decision === "pass" || value.decision === "fail",
    "Review decision is invalid",
  );
  requireValue(
    value.notes === undefined || typeof value.notes === "string",
    "Review notes are invalid",
  );
  return {
    attemptId: value.attemptId,
    replacementCorrect: value.replacementCorrect,
    oldTextRemoved: value.oldTextRemoved,
    styleRating: value.styleRating,
    layoutRating: value.layoutRating,
    unrelatedUnchanged: value.unrelatedUnchanged,
    decision: value.decision,
    ...(value.notes === undefined ? {} : { notes: value.notes }),
  };
}

export function validateEditTextLabState(value: unknown): asserts value is EditTextLabState {
  requireValue(isRecord(value), "Edit Text Lab state must be a plain object");
  requireValue(value.version === EDIT_TEXT_LAB_STATE_VERSION, "State version is invalid");
  requireValue(Array.isArray(value.attempts), "State attempts must be an array");
  requireValue(isRecord(value.reviews), "State reviews must be an object");
  requireValue(isRecord(value.selections), "State selections must be an object");

  const attemptsById = new Map<string, EditTextLabAttempt>();
  for (const rawAttempt of value.attempts) {
    const attempt = snapshotAttempt(rawAttempt);
    requireValue(
      !attemptsById.has(attempt.attemptId),
      `Attempt IDs must be unique: ${attempt.attemptId}`,
    );
    attemptsById.set(attempt.attemptId, attempt);
  }
  for (const [attemptId, rawReview] of Object.entries(value.reviews)) {
    const review = snapshotReview(rawReview);
    requireValue(review.attemptId === attemptId, "Review key and attempt ID must match");
    const attempt = attemptsById.get(attemptId);
    requireValue(attempt, `Review references unknown attempt: ${attemptId}`);
    requireValue(attempt.kind === "run", `Review must reference a run attempt: ${attemptId}`);
  }
  for (const [sampleId, attemptId] of Object.entries(value.selections)) {
    const parsedSampleId = editTextLabSampleIdSchema.safeParse(sampleId);
    requireValue(parsedSampleId.success, `Selection sample ID is invalid: ${sampleId}`);
    requireValue(
      typeof attemptId === "string" && attemptId.trim().length > 0,
      `Selection attempt ID is invalid: ${sampleId}`,
    );
    const attempt = attemptsById.get(attemptId);
    requireValue(attempt, `Selection references unknown attempt: ${attemptId}`);
    requireValue(
      attempt.sampleId === parsedSampleId.data,
      `Selection crosses samples: ${attemptId}`,
    );
  }
}

export function snapshotEditTextLabState(value: unknown): EditTextLabState {
  validateEditTextLabState(value);
  return {
    version: EDIT_TEXT_LAB_STATE_VERSION,
    attempts: value.attempts.map(snapshotAttempt),
    reviews: Object.fromEntries(
      Object.entries(value.reviews).map(([attemptId, review]) => [
        attemptId,
        snapshotReview(review),
      ]),
    ),
    selections: { ...value.selections },
  };
}

export function createRunAttempt(
  run: EditTextLabRunResponse,
  options: EditTextLabAttemptOptions = {},
): EditTextLabAttempt {
  const metadata = makeAttemptMetadata(options);
  return snapshotAttempt({
    ...metadata,
    sampleId: run.sampleId,
    kind: "run",
    status: run.status,
    run,
    skip: null,
  });
}

export function createSkippedAttempt(
  sampleId: EditTextLabSampleId,
  timestamp?: string,
  reason = "OCR did not produce a deterministic ground-truth match",
  attemptId?: string,
): EditTextLabAttempt {
  const metadata = makeAttemptMetadata({ timestamp, attemptId });
  return snapshotAttempt({
    ...metadata,
    sampleId,
    kind: "batch-skip",
    status: "skipped",
    run: null,
    skip: { errorCode: "OCR_REVIEW_REQUIRED", reason },
  });
}

export function appendAttempt(
  state: EditTextLabState,
  attempt: EditTextLabAttempt,
): EditTextLabState {
  validateEditTextLabState(state);
  const snapshot = snapshotAttempt(attempt);
  if (state.attempts.some((existing) => existing.attemptId === snapshot.attemptId)) {
    throw new Error(`Attempt IDs must be unique: ${snapshot.attemptId}`);
  }
  return { ...state, attempts: [...state.attempts, snapshot] };
}

export function recordReview(state: EditTextLabState, review: EditTextLabReview): EditTextLabState {
  validateEditTextLabState(state);
  const snapshot = snapshotReview(review);
  const attempt = state.attempts.find((candidate) => candidate.attemptId === snapshot.attemptId);
  if (!attempt) throw new Error(`Cannot review unknown attempt: ${snapshot.attemptId}`);
  if (attempt.kind !== "run")
    throw new Error(`Reviews require a run attempt: ${snapshot.attemptId}`);
  return { ...state, reviews: { ...state.reviews, [snapshot.attemptId]: snapshot } };
}

export function selectSummaryAttempt(
  state: EditTextLabState,
  sampleId: EditTextLabSampleId,
  attemptId: string | null,
): EditTextLabState {
  validateEditTextLabState(state);
  const parsedSampleId = editTextLabSampleIdSchema.parse(sampleId);
  const selections = { ...state.selections };
  if (attemptId === null) {
    delete selections[parsedSampleId];
  } else {
    const attempt = state.attempts.find((candidate) => candidate.attemptId === attemptId);
    if (!attempt) throw new Error(`Cannot select unknown attempt: ${attemptId}`);
    if (attempt.sampleId !== parsedSampleId) {
      throw new Error(`Cannot select an attempt from another sample: ${attemptId}`);
    }
    selections[parsedSampleId] = attemptId;
  }
  return { ...state, selections };
}

function latestAttempt(attempts: readonly EditTextLabAttempt[]): EditTextLabAttempt | undefined {
  return attempts.reduce<EditTextLabAttempt | undefined>((latest, attempt) => {
    if (!latest) return attempt;
    return Date.parse(attempt.timestamp) >= Date.parse(latest.timestamp) ? attempt : latest;
  }, undefined);
}

export function getSummaryAttempt(
  state: EditTextLabState,
  sampleId: EditTextLabSampleId,
): EditTextLabAttempt | undefined {
  const attempts = state.attempts.filter((attempt) => attempt.sampleId === sampleId);
  const selectedId = state.selections[sampleId];
  const selected = attempts.find((attempt) => attempt.attemptId === selectedId);
  if (selected) return selected;
  const successes = attempts.filter((attempt) => attempt.status === "succeeded");
  return latestAttempt(successes) ?? latestAttempt(attempts);
}
