import { useTranslation } from "react-i18next";
import { FlowIcon } from "./flow-icons";
import { FlowTooltip } from "./reference-tooltip";
import "./save-status.css";

export type NodeFlowSaveState = "saving" | "saved" | "failed";

/**
 * Visible autosave state next to the canvas title: "Saving…", "Saved", or "Save failed" with a
 * retry button. The text doubles as the polite status region for screen readers. A save conflict
 * has its own banner, so the owner passes `null` to hide this.
 */
export function NodeFlowSaveStatus({
  state,
  onRetry,
}: {
  state: NodeFlowSaveState | null;
  onRetry?: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  if (state === null) return null;
  return (
    <span className="nf-save-state" data-save-state={state} role="status" aria-live="polite">
      {state === "failed" ? (
        <>
          <FlowIcon name="save-failed" />
          <span>{t("persist.failed")}</span>
          <FlowTooltip label={t("persist.description")} side="bottom">
            <button
              type="button"
              className="nf-save-state-retry"
              data-save-retry="true"
              onClick={onRetry}
            >
              {t("retrySave")}
            </button>
          </FlowTooltip>
        </>
      ) : (
        <>
          {state === "saved" && <FlowIcon name="save-ok" />}
          {state === "saving" && <span className="nf-save-state-dot" aria-hidden="true" />}
          <span>{t(state === "saving" ? "saving" : "saved")}</span>
        </>
      )}
    </span>
  );
}
