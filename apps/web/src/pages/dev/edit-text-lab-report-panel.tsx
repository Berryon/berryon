import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DownloadSimple, Trash } from "@phosphor-icons/react";
import type { EditTextLabSample } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { serializeEditTextLabJson, serializeEditTextLabMarkdown } from "./edit-text-lab-report";
import { getSummaryAttempt, recordReview, selectSummaryAttempt } from "./edit-text-lab-state";
import { EditTextLabSummary } from "./edit-text-lab-summary";
import type {
  EditTextLabAttempt,
  EditTextLabRating,
  EditTextLabReview,
  EditTextLabState,
} from "./edit-text-lab-types";
import { canHumanPassEditTextAttempt } from "./edit-text-lab-ui";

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
    <div className="flex min-h-12 items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-muted-foreground text-xs">{t(`review.${value ? "yes" : "no"}`)}</span>
        <Switch checked={value} onCheckedChange={onChange} aria-label={label} />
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
  const booleanValue = (value: boolean | null | undefined) => {
    if (value === null || value === undefined) return t("report.notAvailable");
    return t(`review.${value ? "yes" : "no"}`);
  };

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-border border-t pt-3 text-xs">
      <span className="text-muted-foreground">{t("summary.status")}</span>
      <span>{status}</span>
      <span className="text-muted-foreground">{t("summary.error")}</span>
      <span>{errorCode ? t(`errors.${errorCode}`) : t("report.none")}</span>
      <span className="text-muted-foreground">{t("metrics.totalLatency")}</span>
      <span>{formatDuration(run?.timings.totalMs, t)}</span>
      <span className="text-muted-foreground">{t("metrics.ocrLatency")}</span>
      <span>{formatDuration(run?.timings.ocrMs, t)}</span>
      <span className="text-muted-foreground">{t("metrics.editLatency")}</span>
      <span>{formatDuration(run?.timings.editMs, t)}</span>
      <span className="text-muted-foreground">{t("summary.iou")}</span>
      <span>{run?.groundTruthRegionIou?.toFixed(3) ?? t("report.notAvailable")}</span>
      <span className="text-muted-foreground">{t("metrics.changedPixels")}</span>
      <span>{run?.pixelMetrics?.outsideMaskChangedPixelCount ?? t("report.notAvailable")}</span>
      <span className="text-muted-foreground">{t("metrics.changedPercentage")}</span>
      <span>
        {run?.pixelMetrics
          ? t("report.percentageValue", {
              value: run.pixelMetrics.outsideMaskChangedPercentage,
            })
          : t("report.notAvailable")}
      </span>
      <span className="text-muted-foreground">{t("metrics.exactTextMatch")}</span>
      <span>{booleanValue(verification?.normalizedTextMatch)}</span>
      <span className="text-muted-foreground">{t("metrics.oldTextDetected")}</span>
      <span>{booleanValue(verification?.oldTextDetected)}</span>
      <span className="text-muted-foreground">{t("metrics.automaticPass")}</span>
      <span>{booleanValue(verification?.automaticPass)}</span>
      {run ? (
        <details className="col-span-2 mt-1 border-border border-t pt-2">
          <summary className="cursor-pointer font-medium text-foreground">
            {t("diagnostics.title")}
          </summary>
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">{t("diagnostics.recognitionProviderId")}</dt>
            <dd className="break-all">
              {run.providerRequestIds.recognition ?? t("report.notAvailable")}
            </dd>
            <dt className="text-muted-foreground">{t("diagnostics.editProviderId")}</dt>
            <dd className="break-all">{run.providerRequestIds.edit ?? t("report.notAvailable")}</dd>
            <dt className="text-muted-foreground">{t("diagnostics.verificationProviderId")}</dt>
            <dd className="break-all">
              {run.providerRequestIds.verification ?? t("report.notAvailable")}
            </dd>
            <dt className="text-muted-foreground">{t("diagnostics.recognitionId")}</dt>
            <dd className="break-all">{run.recognitionId}</dd>
            <dt className="text-muted-foreground">{t("diagnostics.sourceSha256")}</dt>
            <dd className="break-all">{run.sourceSha256}</dd>
            <dt className="text-muted-foreground">{t("metrics.maskSha")}</dt>
            <dd className="break-all">{run.artifacts.maskSha256 ?? t("report.notAvailable")}</dd>
          </dl>
        </details>
      ) : null}
    </div>
  );
}

export function EditTextLabReportPanel({
  samples,
  selectedSampleId,
  state,
  onStateChange,
  onSelectSample,
  onClear,
}: {
  samples: readonly EditTextLabSample[];
  selectedSampleId: EditTextLabSample["sampleId"];
  state: EditTextLabState;
  onStateChange: (state: EditTextLabState) => void;
  onSelectSample: (sampleId: EditTextLabSample["sampleId"]) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation("editTextLab");
  const attempts = state.attempts.filter((attempt) => attempt.sampleId === selectedSampleId);
  const summary = samples.find((sample) => sample.sampleId === selectedSampleId)
    ? getSummaryAttempt(state, selectedSampleId)
    : undefined;
  const attempt = summary ?? attempts.at(-1);
  const [draft, setDraft] = useState<ReviewDraft>(emptyDraft);

  useEffect(() => {
    if (!attempt) {
      setDraft(emptyDraft);
      return;
    }
    const existing = state.reviews[attempt.attemptId];
    const nextDraft = existing ? { ...existing, notes: existing.notes ?? "" } : emptyDraft;
    setDraft(
      nextDraft.decision === "pass" && !canHumanPassEditTextAttempt(attempt)
        ? { ...nextDraft, decision: "fail" }
        : nextDraft,
    );
  }, [attempt, state.reviews]);

  const canReview = attempt?.kind === "run";
  const canPass = canHumanPassEditTextAttempt(attempt);
  const completedRuns = useMemo(
    () => state.attempts.filter((item) => item.kind === "run").length,
    [state.attempts],
  );

  const saveReview = () => {
    if (!attempt || !canReview) return;
    const review: EditTextLabReview = {
      attemptId: attempt.attemptId,
      ...draft,
      decision: canPass ? draft.decision : "fail",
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
        <Select
          value={attempt?.attemptId ?? ""}
          onValueChange={(nextAttemptId) => {
            onStateChange(selectSummaryAttempt(state, selectedSampleId, nextAttemptId || null));
          }}
          disabled={!attempts.length}
        >
          <SelectTrigger id="edit-text-lab-attempt" className="h-10 bg-background">
            <SelectValue placeholder={t("report.noAttempt")} />
          </SelectTrigger>
          <SelectContent>
            {attempts.map((item) => (
              <SelectItem key={item.attemptId} value={item.attemptId}>
                {`${t(`status.${item.status}`)} · ${new Date(item.timestamp).toLocaleTimeString()}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
                    aria-pressed={draft.decision === decision}
                    disabled={decision === "pass" && !canPass}
                    onClick={() => setDraft((current) => ({ ...current, decision }))}
                    className={
                      draft.decision === decision
                        ? "h-8 rounded-md bg-primary text-primary-foreground text-xs"
                        : "h-8 rounded-md bg-muted text-muted-foreground text-xs hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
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
                <Select
                  value={String(draft[field])}
                  onValueChange={(value) =>
                    setDraft((current) => ({
                      ...current,
                      [field]: Number(value) as EditTextLabRating,
                    }))
                  }
                >
                  <SelectTrigger id={`edit-text-lab-${field}`} className="bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {([1, 2, 3, 4, 5] as const).map((rating) => (
                      <SelectItem key={rating} value={String(rating)}>
                        {t("review.rating", { rating })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ))}
          </div>
          {!canPass ? (
            <p className="text-muted-foreground text-xs">{t("review.passBlocked")}</p>
          ) : null}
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
            {t("review.save")}
          </Button>
        </div>
      ) : null}

      <EditTextLabSummary
        samples={samples}
        selectedSampleId={selectedSampleId}
        state={state}
        onSelectSample={onSelectSample}
      />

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
