import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { useNodeFlowUI } from "./context";
import { isComposingKey } from "./ime-keyboard";
import { createNodeFlowTitleDraft, NODE_FLOW_TITLE_LIMIT } from "./node-title-draft";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";

export function NodeFlowNodeTitle({
  nodeId,
  title,
  fallback,
  selected,
  disabled,
}: {
  nodeId: string;
  title: string;
  fallback: string;
  selected: boolean;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [draft] = useState(() => createNodeFlowTitleDraft(title));
  const [state, setState] = useState(draft.read);
  const reportId = useRef(Symbol(nodeId));
  const wasSelected = useRef(selected);
  const live = useRef({ ui, disabled, nodeId });
  live.current = { ui, disabled, nodeId };
  const publish = () => {
    const next = draft.read();
    reportNodeFlowDraft(live.current.ui.onUncommittedDraftChange, reportId.current, next.dirty);
    setState(next);
  };
  const blur = () => {
    const current = live.current;
    const result = draft.blur(
      (value) => current.ui.onUpdateNode(current.nodeId, { title: value }),
      current.disabled,
    );
    const toastId = `node-flow-title-${current.nodeId}`;
    if (result === "tooLong")
      toast.error(t("p1.titleTooLong", { count: NODE_FLOW_TITLE_LIMIT }), { id: toastId });
    else if (result === "rejected") toast.error(t("saveFailed"), { id: toastId });
    else if (result !== "composing") toast.dismiss(toastId);
    publish();
  };
  const blurRef = useRef(blur);
  blurRef.current = blur;
  useLayoutEffect(() => {
    draft.sync(title);
    const next = draft.read();
    reportNodeFlowDraft(ui.onUncommittedDraftChange, reportId.current, next.dirty);
    setState(next);
  }, [draft, title, ui.onUncommittedDraftChange]);
  useLayoutEffect(() => {
    if (wasSelected.current && !selected) blurRef.current();
    wasSelected.current = selected;
  }, [selected]);
  useEffect(() => {
    const callback = ui.onUncommittedDraftChange;
    const id = reportId.current;
    return () => clearNodeFlowDraft(callback, id);
  }, [ui.onUncommittedDraftChange]);

  let error: string | undefined;
  if (state.tooLong) error = t("p1.titleTooLong", { count: NODE_FLOW_TITLE_LIMIT });
  else if (state.rejected) error = t("saveFailed");
  return (
    <>
      {selected || state.composing ? (
        <div className="nf-node-title-field">
          <span className="nf-node-title-measure" aria-hidden="true">
            {state.value || t("p1.titlePlaceholder")}
          </span>
          <Input
            aria-label={t("media.rename")}
            placeholder={t("p1.titlePlaceholder")}
            value={state.value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            title={error}
            onFocus={() => draft.focus()}
            onChange={(event) => {
              draft.edit(event.target.value);
              publish();
            }}
            onBlur={blur}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== "Escape") return;
              event.stopPropagation();
              if (isComposingKey(event.nativeEvent)) return;
              event.preventDefault();
              if (event.key === "Escape" && !draft.read().composing) {
                // Escape cancels the edit; the canvas must not deselect and blur-save it.
                draft.cancel();
                publish();
              }
            }}
            onCompositionStart={() => {
              draft.setComposing(true);
              publish();
            }}
            onCompositionEnd={(event) => {
              draft.edit(event.currentTarget.value);
              const retryBlur = draft.setComposing(false);
              draft.sync(title);
              if (retryBlur) blur();
              else publish();
            }}
            className="nf-node-title-input nodrag nopan nowheel"
          />
          {error && (
            <span className="sr-only" role="alert">
              {error}
            </span>
          )}
        </div>
      ) : (
        <h2>{title || fallback}</h2>
      )}
      <span
        aria-hidden="true"
        style={{ display: "inline-flex", flexShrink: 0, alignItems: "center" }}
      />
    </>
  );
}
