import { cn } from "@/lib/utils";
import type { EditTextLabSample } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { getSummaryAttempt } from "./edit-text-lab-state";
import type { EditTextLabSampleId, EditTextLabState } from "./edit-text-lab-types";

export function EditTextLabSummary({
  samples,
  selectedSampleId,
  state,
  onSelectSample,
}: {
  samples: readonly EditTextLabSample[];
  selectedSampleId: EditTextLabSampleId;
  state: EditTextLabState;
  onSelectSample: (sampleId: EditTextLabSampleId) => void;
}) {
  const { t } = useTranslation("editTextLab");

  return (
    <div className="space-y-2 border-border border-t pt-4">
      <h2 className="font-medium text-sm">{t("summary.title")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-xs">
          <thead>
            <tr className="border-border border-b text-left text-muted-foreground">
              <th className="pb-2 font-medium">{t("summary.sample")}</th>
              <th className="pb-2 font-medium">{t("summary.status")}</th>
              <th className="pb-2 font-medium">{t("summary.latency")}</th>
              <th className="pb-2 font-medium">{t("summary.decision")}</th>
            </tr>
          </thead>
          <tbody>
            {samples.map((sample) => {
              const attempt = getSummaryAttempt(state, sample.sampleId);
              const review = attempt ? state.reviews[attempt.attemptId] : undefined;
              return (
                <tr
                  key={sample.sampleId}
                  className={cn(
                    "border-border/70 border-b last:border-b-0",
                    sample.sampleId === selectedSampleId && "bg-muted/40",
                  )}
                >
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      className="font-medium hover:underline"
                      onClick={() => onSelectSample(sample.sampleId)}
                    >
                      {t(sample.titleKey)}
                    </button>
                  </td>
                  <td className="py-2 pr-3">
                    {attempt ? t(`status.${attempt.status}`) : t("summary.noAttempt")}
                  </td>
                  <td className="py-2 pr-3">
                    {attempt?.run
                      ? t("report.durationValue", { value: attempt.run.timings.totalMs })
                      : t("report.notAvailable")}
                  </td>
                  <td className="py-2">
                    {review ? t(`review.${review.decision}`) : t("report.notAvailable")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
