import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DownloadSimple, Trash } from "@phosphor-icons/react";
import type { EditTextLabSample } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { serializeEditTextLabJson, serializeEditTextLabMarkdown } from "./edit-text-lab-report";
import { getSummaryAttempt, recordReview, selectSummaryAttempt } from "./edit-text-lab-state";
import type {
  EditTextLabAttempt,
  EditTextLabRating,
  EditTextLabReview,
  EditTextLabState,
} from "./edit-text-lab-types";

type ReviewDraft = Omit<EditTextLabReview, "attemptId">;

const emptyDraft: ReviewDraft = {
  replacementCorrect: false,
  oldTextRemoved: false,
  styleRating: 3,
  layoutRating: 3,
  unrelatedUnchanged: false,
  decision: "fail",
  notes: "",
};

function downloadReport(contents: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatDuration(
  value: number | null | undefined,
  t: (key: string, options?: { value: number }) => string,
) {
  return value === null || value === undefined
    ? t("report.notAvailable")
    : t("report.durationValue", { value });
}

function ReviewChoice({
  value,
  onChange,
  label,
  t,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  t: (key: string) => string;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm">{label}</span>
      <div className="grid grid-cols-2 gap-1">
        {[true, false].map((choice) => (
          <button
            key={String(choice)}
            type="button"
            aria-pressed={value === choice}
            onClick={() => onChange(choice)}
            className={
              value === choice
                ? "h-8 rounded-md bg-primary text-primary-foreground text-xs"
                : "h-8 rounded-md bg-muted text-muted-foreground text-xs hover:bg-accent"
            }
          >
            {t(`review.${choice ? "yes" : "no"}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

function AttemptEvidence({ attempt }: { attempt: EditTextLabAttempt }) {
  const { t } = useTranslation("editTextLab");
  const run = attempt.run;
  const verification = run?.verification;
  const status = t(`status.${attempt.status}`);
  const errorCode = run?.errorCode ?? verification?.errorCode ?? attempt.skip?.errorCode;

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-border border-t pt-3 text-xs">
      <span className="text-muted-foreground">{t("summary.status")}</span>
      <span>{status}</span>
      <span className="text-muted-foreground">{t("summary.error")}</span>
      <span>{errorCode ? t(`errors.${errorCode}`) : t("report.none")}</span>
      <span className="text-muted-foreground">{t("metrics.totalLatency")}</span>
      <span>{formatDuration(run?.timings.totalMs, t)}</span>
      <span className="text-muted-foreground">{t("summary.iou")}</span>
      <span>{run?.groundTruthRegionIou?.toFixed(3) ?? t("report.notAvailable")}</span>
      <span className="text-muted-foreground">{t("metrics.changedPixels")}</span>
      <span>{run?.pixelMetrics?.outsideMaskChangedPixelCount ?? t("report.notAvailable")}</span>
      <span className="text-muted-foreground">{t("metrics.automaticPass")}</span>
      <span>
        {verification
          ? t(`review.${verification.automaticPass ? "yes" : "no"}`)
          : t("report.notAvailable")}
      </span>
    </div>
  );
}

export function EditTextLabReportPanel({
  samples,
  selectedSampleId,
  state,
  onStateChange,
  onClear,
}: {
  samples: readonly EditTextLabSample[];
  selectedSampleId: string;
  state: EditTextLabState;
  onStateChange: (state: EditTextLabState) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation("editTextLab");
  const attempts = state.attempts.filter((attempt) => attempt.sampleId === selectedSampleId);
  const summary = samples.find((sample) => sample.sampleId === selectedSampleId)
    ? getSummaryAttempt(state, selectedSampleId as EditTextLabSample["sampleId"])
    : undefined;
  const [attemptId, setAttemptId] = useState<string>(summary?.attemptId ?? "");
  const attempt =
    attempts.find((candidate) => candidate.attemptId === attemptId) ?? summary ?? attempts.at(-1);
  const [draft, setDraft] = useState<ReviewDraft>(emptyDraft);

  useEffect(() => {
    if (!attempt) {
      setAttemptId("");
      setDraft(emptyDraft);
      return;
    }
    setAttemptId(attempt.attemptId);
    const existing = state.reviews[attempt.attemptId];
    setDraft(existing ? { ...existing, notes: existing.notes ?? "" } : emptyDraft);
  }, [attempt, state.reviews]);

  const canReview = attempt?.kind === "run";
  const completedRuns = useMemo(
    () => state.attempts.filter((item) => item.kind === "run").length,
    [state.attempts],
  );

  const saveReview = () => {
    if (!attempt || !canReview) return;
    const review: EditTextLabReview = {
      attemptId: attempt.attemptId,
      ...draft,
      notes: draft.notes?.trim() || undefined,
    };
    onStateChange(recordReview(state, review));
  };

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium text-sm">{t("review.title")}</h2>
        <span className="text-muted-foreground text-xs">
          {completedRuns
            ? t("controls.completedRuns", { count: completedRuns })
            : t("controls.noCompletedRuns")}
        </span>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="edit-text-lab-attempt" className="text-sm">
          {t("review.attempt")}
        </label>
        <select
          id="edit-text-lab-attempt"
          value={attempt?.attemptId ?? ""}
          onChange={(event) => {
            const nextAttemptId = event.target.value;
            setAttemptId(nextAttemptId);
            onStateChange(
              selectSummaryAttempt(
                state,
                selectedSampleId as EditTextLabSample["sampleId"],
                nextAttemptId || null,
              ),
            );
          }}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          disabled={!attempts.length}
        >
          {!attempts.length ? <option value="">{t("report.noAttempt")}</option> : null}
          {attempts.map((item) => (
            <option
              key={item.attemptId}
              value={item.attemptId}
            >{`${t(`status.${item.status}`)} · ${new Date(item.timestamp).toLocaleTimeString()}`}</option>
          ))}
        </select>
      </div>

      {attempt ? <AttemptEvidence attempt={attempt} /> : null}

      {canReview ? (
        <div className="space-y-3 border-border border-t pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReviewChoice
              value={draft.replacementCorrect}
              onChange={(replacementCorrect) =>
                setDraft((current) => ({ ...current, replacementCorrect }))
              }
              label={t("review.replacementCorrect")}
              t={t}
            />
            <ReviewChoice
              value={draft.oldTextRemoved}
              onChange={(oldTextRemoved) => setDraft((current) => ({ ...current, oldTextRemoved }))}
              label={t("review.oldTextRemoved")}
              t={t}
            />
            <ReviewChoice
              value={draft.unrelatedUnchanged}
              onChange={(unrelatedUnchanged) =>
                setDraft((current) => ({ ...current, unrelatedUnchanged }))
              }
              label={t("review.unrelatedUnchanged")}
              t={t}
            />
            <div className="grid gap-1.5">
              <span className="text-sm">{t("review.decision")}</span>
              <div className="grid grid-cols-2 gap-1">
                {(["pass", "fail"] as const).map((decision) => (
                  <button
                    key={decision}
                    type="button"
                    onClick={() => setDraft((current) => ({ ...current, decision }))}
                    className={
                      draft.decision === decision
                        ? "h-8 rounded-md bg-primary text-primary-foreground text-xs"
                        : "h-8 rounded-md bg-muted text-muted-foreground text-xs hover:bg-accent"
                    }
                  >
                    {t(`review.${decision}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(["styleRating", "layoutRating"] as const).map((field) => (
              <label
                key={field}
                htmlFor={`edit-text-lab-${field}`}
                className="grid gap-1.5 text-sm"
              >
                {t(`review.${field}`)}
                <Input
                  id={`edit-text-lab-${field}`}
                  type="number"
                  min="1"
                  max="5"
                  value={draft[field]}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [field]: Math.max(
                        1,
                        Math.min(5, Number(event.target.value) || 1),
                      ) as EditTextLabRating,
                    }))
                  }
                  className="h-9 rounded-md"
                />
              </label>
            ))}
          </div>
          <label className="grid gap-1.5 text-sm" htmlFor="edit-text-lab-notes">
            {t("review.notes")}
            <Textarea
              id="edit-text-lab-notes"
              value={draft.notes ?? ""}
              onChange={(event) =>
                setDraft((current) => ({ ...current, notes: event.target.value }))
              }
              placeholder={t("review.notesPlaceholder")}
              className="min-h-20 rounded-md"
            />
          </label>
          <Button type="button" size="sm" onClick={saveReview} className="rounded-md">
            {t("review.title")}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 border-border border-t pt-4">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-md"
          onClick={() =>
            downloadReport(
              serializeEditTextLabJson(state),
              "edit-text-lab.json",
              "application/json",
            )
          }
        >
          <DownloadSimple />
          {t("controls.exportJson")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-md"
          onClick={() =>
            downloadReport(
              serializeEditTextLabMarkdown(state, t),
              "edit-text-lab.md",
              "text/markdown",
            )
          }
        >
          <DownloadSimple />
          {t("controls.exportMarkdown")}
        </Button>
        <Button type="button" size="sm" variant="ghost" className="rounded-md" onClick={onClear}>
          <Trash />
          {t("controls.clearSession")}
        </Button>
      </div>
    </section>
  );
}
