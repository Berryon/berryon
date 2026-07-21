import {
  EDIT_TEXT_LAB_SAMPLE_IDS,
  type EditTextLabRunResponse,
  type EditTextLabSample,
  type OcrRegion,
  editTextLabRunResponseSchema,
  editTextLabSampleIdSchema,
} from "@repo/shared";
import {
  EDIT_TEXT_LAB_STATE_VERSION,
  EDIT_TEXT_LAB_STORAGE_KEY,
  type EditTextLabAttempt,
  type EditTextLabAttemptOptions,
  type EditTextLabMatch,
  type EditTextLabReview,
  type EditTextLabSampleId,
  type EditTextLabState,
  type EditTextLabStorage,
} from "./edit-text-lab-types";

export { EDIT_TEXT_LAB_STORAGE_KEY } from "./edit-text-lab-types";

export function createEmptyEditTextLabState(): EditTextLabState {
  return { version: 1, attempts: [], reviews: {}, selections: {} };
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

export function createRunAttempt(
  run: EditTextLabRunResponse,
  options: EditTextLabAttemptOptions = {},
): EditTextLabAttempt {
  const metadata = makeAttemptMetadata(options);
  const parsedRun = editTextLabRunResponseSchema.parse(run);
  return {
    ...metadata,
    sampleId: parsedRun.sampleId,
    kind: "run",
    status: parsedRun.status,
    run: parsedRun,
    skip: null,
  };
}

export function createSkippedAttempt(
  sampleId: EditTextLabSampleId,
  timestamp?: string,
  reason = "OCR did not produce a deterministic ground-truth match",
  attemptId?: string,
): EditTextLabAttempt {
  const metadata = makeAttemptMetadata({ timestamp, attemptId });
  return {
    ...metadata,
    sampleId: editTextLabSampleIdSchema.parse(sampleId),
    kind: "batch-skip",
    status: "skipped",
    run: null,
    skip: { errorCode: "OCR_REVIEW_REQUIRED", reason },
  };
}

export function appendAttempt(
  state: EditTextLabState,
  attempt: EditTextLabAttempt,
): EditTextLabState {
  if (state.attempts.some((existing) => existing.attemptId === attempt.attemptId)) {
    throw new Error(`Attempt IDs must be unique: ${attempt.attemptId}`);
  }
  return { ...state, attempts: [...state.attempts, attempt] };
}

function isRating(value: unknown): value is EditTextLabReview["styleRating"] {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

function validateReview(review: EditTextLabReview): void {
  if (!review.attemptId || !isRating(review.styleRating) || !isRating(review.layoutRating)) {
    throw new Error("Review ratings must be integers from 1 through 5");
  }
  if (review.notes !== undefined && typeof review.notes !== "string") {
    throw new Error("Review notes must be a string");
  }
}

export function recordReview(state: EditTextLabState, review: EditTextLabReview): EditTextLabState {
  validateReview(review);
  if (!state.attempts.some((attempt) => attempt.attemptId === review.attemptId)) {
    throw new Error(`Cannot review unknown attempt: ${review.attemptId}`);
  }
  return { ...state, reviews: { ...state.reviews, [review.attemptId]: { ...review } } };
}

export function selectSummaryAttempt(
  state: EditTextLabState,
  sampleId: EditTextLabSampleId,
  attemptId: string | null,
): EditTextLabState {
  const selections = { ...state.selections };
  if (attemptId === null) {
    delete selections[sampleId];
  } else {
    const attempt = state.attempts.find((candidate) => candidate.attemptId === attemptId);
    if (!attempt) throw new Error(`Cannot select unknown attempt: ${attemptId}`);
    if (attempt.sampleId !== sampleId) {
      throw new Error(`Cannot select an attempt from another sample: ${attemptId}`);
    }
    selections[sampleId] = attemptId;
  }
  return { ...state, selections };
}

function latestAttempt(attempts: readonly EditTextLabAttempt[]): EditTextLabAttempt | undefined {
  return attempts.reduce<EditTextLabAttempt | undefined>((latest, attempt) => {
    if (!latest) return attempt;
    const timestampOrder = attempt.timestamp.localeCompare(latest.timestamp);
    return timestampOrder >= 0 ? attempt : latest;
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

function isAttempt(value: unknown): value is EditTextLabAttempt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const attempt = value as Partial<EditTextLabAttempt>;
  if (
    typeof attempt.attemptId !== "string" ||
    attempt.attemptId.length === 0 ||
    typeof attempt.timestamp !== "string" ||
    Number.isNaN(Date.parse(attempt.timestamp)) ||
    !editTextLabSampleIdSchema.safeParse(attempt.sampleId).success ||
    (attempt.kind !== "run" && attempt.kind !== "batch-skip") ||
    (attempt.status !== "succeeded" && attempt.status !== "failed" && attempt.status !== "skipped")
  ) {
    return false;
  }
  if (attempt.kind === "run") {
    const parsedRun = editTextLabRunResponseSchema.safeParse(attempt.run);
    return (
      attempt.status !== "skipped" &&
      attempt.skip === null &&
      parsedRun.success &&
      parsedRun.data.sampleId === attempt.sampleId &&
      parsedRun.data.status === attempt.status
    );
  }
  return Boolean(
    attempt.status === "skipped" &&
      attempt.run === null &&
      attempt.skip?.errorCode === "OCR_REVIEW_REQUIRED" &&
      typeof attempt.skip.reason === "string",
  );
}

function isReview(value: unknown): value is EditTextLabReview {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const review = value as Partial<EditTextLabReview>;
  return (
    typeof review.attemptId === "string" &&
    typeof review.replacementCorrect === "boolean" &&
    typeof review.oldTextRemoved === "boolean" &&
    isRating(review.styleRating) &&
    isRating(review.layoutRating) &&
    typeof review.unrelatedUnchanged === "boolean" &&
    (review.decision === "pass" || review.decision === "fail") &&
    (review.notes === undefined || typeof review.notes === "string")
  );
}

export function deserializeEditTextLabState(raw: string | null): EditTextLabState {
  if (!raw) return createEmptyEditTextLabState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return createEmptyEditTextLabState();
    const value = parsed as Partial<EditTextLabState>;
    if (value.version !== EDIT_TEXT_LAB_STATE_VERSION || !Array.isArray(value.attempts)) {
      return createEmptyEditTextLabState();
    }
    if (value.attempts.some((attempt) => !isAttempt(attempt))) return createEmptyEditTextLabState();
    const attempts = value.attempts as EditTextLabAttempt[];
    const attemptIds = new Set(attempts.map((attempt) => attempt.attemptId));
    if (
      attemptIds.size !== attempts.length ||
      !value.reviews ||
      typeof value.reviews !== "object" ||
      Array.isArray(value.reviews)
    ) {
      return createEmptyEditTextLabState();
    }
    const reviews = value.reviews as Record<string, unknown>;
    if (
      Object.entries(reviews).some(
        ([attemptId, review]) =>
          !isReview(review) || review.attemptId !== attemptId || !attemptIds.has(attemptId),
      )
    ) {
      return createEmptyEditTextLabState();
    }
    if (
      !value.selections ||
      typeof value.selections !== "object" ||
      Array.isArray(value.selections)
    )
      return createEmptyEditTextLabState();
    const selections: EditTextLabState["selections"] = {};
    for (const [sampleId, attemptId] of Object.entries(value.selections)) {
      const parsedSampleId = editTextLabSampleIdSchema.safeParse(sampleId);
      if (!parsedSampleId.success || typeof attemptId !== "string") continue;
      const attempt = attempts.find((candidate) => candidate.attemptId === attemptId);
      if (attempt?.sampleId === parsedSampleId.data) selections[parsedSampleId.data] = attemptId;
    }
    return {
      version: EDIT_TEXT_LAB_STATE_VERSION,
      attempts,
      reviews: reviews as Record<string, EditTextLabReview>,
      selections,
    };
  } catch {
    return createEmptyEditTextLabState();
  }
}

export function loadEditTextLabState(
  storage: Pick<EditTextLabStorage, "getItem">,
): EditTextLabState {
  try {
    return deserializeEditTextLabState(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY));
  } catch {
    return createEmptyEditTextLabState();
  }
}

export function saveEditTextLabState(
  state: EditTextLabState,
  storage: Pick<EditTextLabStorage, "setItem">,
): void {
  try {
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, serializeEditTextLabJson(state));
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
}

export function clearEditTextLabSession(storage: Pick<EditTextLabStorage, "removeItem">): void {
  try {
    storage.removeItem(EDIT_TEXT_LAB_STORAGE_KEY);
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
}

type ReportTranslateOptions = Record<string, string | number>;
type ReportTranslate = (key: string, options?: ReportTranslateOptions) => string;

function reportText(
  translate: ReportTranslate,
  path: string,
  options?: ReportTranslateOptions,
): string {
  return translate(`editTextLab:${path}`, options);
}

function reportLine(label: string, value: string): string {
  return `- ${label}: ${value}`;
}

function reportBoolean(value: boolean | null | undefined, translate: ReportTranslate): string {
  if (value === null || value === undefined) return reportText(translate, "report.notAvailable");
  return reportText(translate, `review.${value ? "yes" : "no"}`);
}

function reportDuration(value: number | null | undefined, translate: ReportTranslate): string {
  return value === null || value === undefined
    ? reportText(translate, "report.notAvailable")
    : reportText(translate, "report.durationValue", { value });
}

function reportMetrics(
  attempt: EditTextLabAttempt,
  review: EditTextLabReview | undefined,
  translate: ReportTranslate,
): string[] {
  const run = attempt.run;
  const verification = run?.verification;
  const notAvailable = reportText(translate, "report.notAvailable");
  const errorCode = run?.errorCode ?? run?.verification?.errorCode ?? attempt.skip?.errorCode;
  const error = errorCode
    ? reportText(translate, `errors.${errorCode}`)
    : reportText(translate, "report.none");
  const changedPixels = run?.pixelMetrics
    ? reportText(translate, "report.pixelCountValue", {
        value: run.pixelMetrics.outsideMaskChangedPixelCount,
      })
    : notAvailable;
  const changedPercentage = run?.pixelMetrics
    ? reportText(translate, "report.percentageValue", {
        value: run.pixelMetrics.outsideMaskChangedPercentage,
      })
    : notAvailable;
  return [
    reportLine(
      reportText(translate, "summary.status"),
      reportText(translate, `status.${attempt.status}`),
    ),
    reportLine(reportText(translate, "summary.error"), error),
    reportLine(
      reportText(translate, "summary.iou"),
      run?.groundTruthRegionIou === null || run?.groundTruthRegionIou === undefined
        ? notAvailable
        : run.groundTruthRegionIou.toFixed(3),
    ),
    reportLine(
      reportText(translate, "metrics.ocrLatency"),
      reportDuration(run?.timings.ocrMs, translate),
    ),
    reportLine(
      reportText(translate, "metrics.editLatency"),
      reportDuration(run?.timings.editMs, translate),
    ),
    reportLine(
      reportText(translate, "metrics.totalLatency"),
      reportDuration(run?.timings.totalMs, translate),
    ),
    reportLine(reportText(translate, "metrics.changedPixels"), changedPixels),
    reportLine(reportText(translate, "metrics.changedPercentage"), changedPercentage),
    reportLine(
      reportText(translate, "metrics.exactTextMatch"),
      reportBoolean(verification?.normalizedTextMatch, translate),
    ),
    reportLine(
      reportText(translate, "metrics.oldTextDetected"),
      reportBoolean(verification?.oldTextDetected, translate),
    ),
    reportLine(
      reportText(translate, "metrics.automaticPass"),
      reportBoolean(verification?.automaticPass, translate),
    ),
    reportLine(
      reportText(translate, "review.replacementCorrect"),
      review ? reportBoolean(review.replacementCorrect, translate) : notAvailable,
    ),
    reportLine(
      reportText(translate, "review.oldTextRemoved"),
      review ? reportBoolean(review.oldTextRemoved, translate) : notAvailable,
    ),
    reportLine(
      reportText(translate, "review.styleRating"),
      review
        ? reportText(translate, "review.rating", { rating: review.styleRating })
        : notAvailable,
    ),
    reportLine(
      reportText(translate, "review.layoutRating"),
      review
        ? reportText(translate, "review.rating", { rating: review.layoutRating })
        : notAvailable,
    ),
    reportLine(
      reportText(translate, "review.unrelatedUnchanged"),
      review ? reportBoolean(review.unrelatedUnchanged, translate) : notAvailable,
    ),
    reportLine(
      reportText(translate, "review.decision"),
      review ? reportText(translate, `review.${review.decision}`) : notAvailable,
    ),
    reportLine(reportText(translate, "review.notes"), review?.notes?.trim() || notAvailable),
  ];
}

export function serializeEditTextLabJson(state: EditTextLabState): string {
  return JSON.stringify(
    {
      schema: "edit-text-lab",
      version: EDIT_TEXT_LAB_STATE_VERSION,
      storageKey: EDIT_TEXT_LAB_STORAGE_KEY,
      attempts: state.attempts,
      reviews: state.reviews,
      selections: state.selections,
    },
    null,
    2,
  );
}

export function serializeEditTextLabMarkdown(
  state: EditTextLabState,
  translate: ReportTranslate,
): string {
  const lines = [
    `# ${reportText(translate, "report.title")}`,
    "",
    `${reportText(translate, "report.schemaVersion")}: ${EDIT_TEXT_LAB_STATE_VERSION}`,
    "",
  ];
  for (const sampleId of EDIT_TEXT_LAB_SAMPLE_IDS) {
    const attempt = getSummaryAttempt(state, sampleId);
    lines.push(`## ${translate(`editTextLab:samples.${sampleId}.title`)}`, "");
    if (!attempt) {
      lines.push(
        reportLine(
          reportText(translate, "summary.status"),
          reportText(translate, "report.noAttempt"),
        ),
        "",
      );
      continue;
    }
    lines.push(
      reportLine(reportText(translate, "report.attemptId"), attempt.attemptId),
      reportLine(reportText(translate, "report.timestamp"), attempt.timestamp),
      ...reportMetrics(attempt, state.reviews[attempt.attemptId], translate),
      "",
    );
  }
  return lines.join("\n");
}

export function getEditTextLabBrowserStorage(): EditTextLabStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
