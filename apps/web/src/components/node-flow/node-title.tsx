import type { Icon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  MediaLabelIcon,
  MediaLabelName,
  mediaLabelColor,
  mediaLabelRow,
  zoomStable,
} from "@/components/canvas/media-label-view";
import { useNodeFlowUI } from "./context";
import { isComposingKey } from "./ime-keyboard";
import { createNodeFlowTitleDraft, NODE_FLOW_TITLE_LIMIT } from "./node-title-draft";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";

/** The design canvas media label: double-click or Enter renames, Escape cancels. */
export function NodeFlowNodeTitle({
  nodeId,
  icon,
  title,
  fallback,
  selected,
  disabled,
  children,
}: {
  nodeId: string;
  icon: Icon;
  title: string;
  fallback: string;
  selected: boolean;
  disabled: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [draft] = useState(() => createNodeFlowTitleDraft(title));
  const [state, setState] = useState(draft.read);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const label = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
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
    else if (result !== "composing") {
      toast.dismiss(toastId);
      setEditing(false);
    }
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
  useLayoutEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      label.current?.focus({ preventScroll: true });
    }
  }, [editing]);

  let error: string | undefined;
  if (state.tooLong) error = t("p1.titleTooLong", { count: NODE_FLOW_TITLE_LIMIT });
  else if (state.rejected) error = t("saveFailed");
  const color = mediaLabelColor(selected);
  const rename = () => {
    if (!disabled) setEditing(true);
  };
  if (editing || state.composing || (selected && state.dirty))
    return (
      <div className="flex min-w-0 flex-1 items-center" style={mediaLabelRow}>
        <MediaLabelIcon icon={icon} color={color} />
        <input
          ref={input}
          type="text"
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
            event.stopPropagation();
            if (event.key !== "Enter" && event.key !== "Escape") return;
            if (isComposingKey(event.nativeEvent)) return;
            event.preventDefault();
            restoreFocus.current = true;
            if (event.key === "Enter") blur();
            else if (!draft.read().composing) {
              draft.cancel();
              publish();
              setEditing(false);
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
          className="nodrag nopan nowheel min-w-0 flex-1 border-none bg-transparent p-0 leading-tight outline-hidden placeholder:text-muted-foreground"
          style={{ fontSize: zoomStable(12), color }}
        />
        {error && (
          <span className="sr-only" role="alert">
            {error}
          </span>
        )}
      </div>
    );
  return (
    <MediaLabelName
      ref={label}
      icon={icon}
      name={title || fallback}
      color={color}
      title={title || fallback}
      disabled={disabled}
      tabIndex={selected ? 0 : -1}
      onDoubleClick={(event) => {
        event.stopPropagation();
        rename();
      }}
      onClick={(event) => {
        if (event.detail === 0) rename();
      }}
    >
      {children}
    </MediaLabelName>
  );
}
