import { EDIT_TEXT_LAB_SAMPLE_IDS } from "@repo/shared";
import { getSummaryAttempt, snapshotEditTextLabState } from "./edit-text-lab-state";
import {
  EDIT_TEXT_LAB_STATE_VERSION,
  EDIT_TEXT_LAB_STORAGE_KEY,
  type EditTextLabAttempt,
  type EditTextLabReview,
  type EditTextLabState,
} from "./edit-text-lab-types";

type ReportTranslateOptions = Record<string, string | number>;
export type EditTextLabReportTranslate = (key: string, options?: ReportTranslateOptions) => string;

function reportText(
  translate: EditTextLabReportTranslate,
  path: string,
  options?: ReportTranslateOptions,
): string {
  return translate(`editTextLab:${path}`, options);
}

function reportLine(label: string, value: string): string {
  return `- ${label}: ${value}`;
}

function reportBoolean(
  value: boolean | null | undefined,
  translate: EditTextLabReportTranslate,
): string {
  if (value === null || value === undefined) return reportText(translate, "report.notAvailable");
  return reportText(translate, `review.${value ? "yes" : "no"}`);
}

function reportDuration(
  value: number | null | undefined,
  translate: EditTextLabReportTranslate,
): string {
  return value === null || value === undefined
    ? reportText(translate, "report.notAvailable")
    : reportText(translate, "report.durationValue", { value });
}

function reportFreeForm(value: string): string {
  return value
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r\n?|\n|\u2028|\u2029/g, "<br>");
}

function reportMetrics(
  attempt: EditTextLabAttempt,
  review: EditTextLabReview | undefined,
  translate: EditTextLabReportTranslate,
): string[] {
  const run = attempt.run;
  const verification = run?.verification;
  const notAvailable = reportText(translate, "report.notAvailable");
  const errorCode = run?.errorCode ?? verification?.errorCode ?? attempt.skip?.errorCode;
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
  const skipReason = attempt.skip ? reportFreeForm(attempt.skip.reason) || notAvailable : null;
  return [
    reportLine(
      reportText(translate, "summary.status"),
      reportText(translate, `status.${attempt.status}`),
    ),
    reportLine(reportText(translate, "summary.error"), error),
    ...(skipReason ? [reportLine(reportText(translate, "report.skipReason"), skipReason)] : []),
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
    reportLine(
      reportText(translate, "review.notes"),
      review?.notes ? reportFreeForm(review.notes) || notAvailable : notAvailable,
    ),
  ];
}

export function serializeEditTextLabJson(state: EditTextLabState): string {
  const snapshot = snapshotEditTextLabState(state);
  return JSON.stringify(
    {
      schema: "edit-text-lab",
      version: EDIT_TEXT_LAB_STATE_VERSION,
      storageKey: EDIT_TEXT_LAB_STORAGE_KEY,
      attempts: snapshot.attempts,
      reviews: snapshot.reviews,
      selections: snapshot.selections,
    },
    null,
    2,
  );
}

export function serializeEditTextLabMarkdown(
  state: EditTextLabState,
  translate: EditTextLabReportTranslate,
): string {
  const snapshot = snapshotEditTextLabState(state);
  const lines = [
    `# ${reportText(translate, "report.title")}`,
    "",
    `${reportText(translate, "report.schemaVersion")}: ${EDIT_TEXT_LAB_STATE_VERSION}`,
    "",
  ];
  for (const sampleId of EDIT_TEXT_LAB_SAMPLE_IDS) {
    const attempt = getSummaryAttempt(snapshot, sampleId);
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
      ...reportMetrics(attempt, snapshot.reviews[attempt.attemptId], translate),
      "",
    );
  }
  return lines.join("\n");
}
