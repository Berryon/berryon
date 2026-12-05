import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useNodeFlowUI } from "./context";
import { isComposingKey } from "./ime-keyboard";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";
import {
  createWorkbenchTitleDraft,
  WORKBENCH_TITLE_INPUT_LIMIT,
  type WorkbenchTitleSaveOutcome,
} from "./workbench-title-draft";

export function NodeFlowWorkbenchTitle({
  title,
  projectId,
  disabled = false,
  onCommit,
  outcome,
}: {
  title: string;
  projectId: string;
  disabled?: boolean;
  onCommit: (value: string) => boolean;
  outcome: WorkbenchTitleSaveOutcome | null;
}) {
  const { t } = useTranslation("nodeFlow");
  const { onUncommittedDraftChange } = useNodeFlowUI();
  const reducedMotion = useReducedMotion();
  const [draft] = useState(() => createWorkbenchTitleDraft(title));
  const [state, setState] = useState(draft.read);
  const reportId = useRef(Symbol(projectId));
  const live = useRef({ onCommit, disabled, onUncommittedDraftChange });
  live.current = { onCommit, disabled, onUncommittedDraftChange };
  const publish = () => {
    const next = draft.read();
    reportNodeFlowDraft(live.current.onUncommittedDraftChange, reportId.current, next.dirty);
    setState(next);
  };
  const commit = () => {
    const result = draft.commit(live.current.onCommit, live.current.disabled);
    const toastId = `workbench-title-${projectId}`;
    if (result === "tooLong")
      toast.error(t("p1.titleTooLong", { count: WORKBENCH_TITLE_INPUT_LIMIT }), { id: toastId });
    else if (result === "rejected") toast.error(t("saveFailed"), { id: toastId });
    else if (result !== "composing") toast.dismiss(toastId);
    publish();
  };
  const selectOnEntry = useCallback((input: HTMLInputElement | null) => {
    if (!input) return;
    input.focus();
    input.select();
  }, []);
  useLayoutEffect(() => {
    draft.sync(title);
    setState(draft.read());
  }, [draft, title]);
  useLayoutEffect(() => {
    if (!outcome || !draft.settle(outcome)) return;
    const next = draft.read();
    reportNodeFlowDraft(onUncommittedDraftChange, reportId.current, next.dirty);
    setState(next);
  }, [draft, outcome, onUncommittedDraftChange]);
  useEffect(() => {
    const id = reportId.current;
    reportNodeFlowDraft(onUncommittedDraftChange, id, draft.read().dirty);
    return () => clearNodeFlowDraft(onUncommittedDraftChange, id);
  }, [draft, onUncommittedDraftChange]);

  let error: string | undefined;
  if (state.tooLong) error = t("p1.titleTooLong", { count: WORKBENCH_TITLE_INPUT_LIMIT });
  else if (state.rejected) error = t("saveFailed");
  return (
    <span className="nf-workbench-title-slot" data-state={state.editing ? "editing" : "idle"}>
      <motion.span
        className="nf-workbench-title-surface"
        aria-hidden="true"
        initial={false}
        animate={{ opacity: state.editing ? 1 : 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
      />
      {state.editing ? (
        <input
          ref={selectOnEntry}
          className="nf-workbench-title"
          maxLength={WORKBENCH_TITLE_INPUT_LIMIT}
          value={state.value}
          aria-label={t("workbench.rename")}
          aria-invalid={error ? true : undefined}
          title={error}
          disabled={disabled}
          onChange={(event) => {
            draft.edit(event.target.value);
            publish();
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== "Escape") return;
            event.stopPropagation();
            if (isComposingKey(event.nativeEvent) || draft.read().composing) return;
            event.preventDefault();
            // Enter saves, Escape discards; both leave the edit mode.
            if (event.key === "Escape") {
              draft.cancel();
              publish();
              return;
            }
            commit();
          }}
          onCompositionStart={() => {
            draft.setComposing(true);
            publish();
          }}
          onCompositionEnd={(event) => {
            draft.edit(event.currentTarget.value);
            if (draft.setComposing(false)) commit();
            else publish();
          }}
        />
      ) : (
        <button
          type="button"
          className="nf-workbench-title"
          aria-label={t("workbench.rename")}
          disabled={disabled}
          onClick={() => {
            draft.begin(title);
            publish();
          }}
        >
          {title || t("newProject")}
        </button>
      )}
      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
