import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { zoomStable } from "@/components/canvas/media-label-view";
import { cn } from "@/lib/utils";
import { isComposingKey } from "./ime-keyboard";
import { nodeFlowWheelGuard } from "./wheel-guard";

export const TEXT_NODE_TYPE: CSSProperties = {
  fontSize: `min(max(14px, ${zoomStable(11)}), 28px)`,
  lineHeight: 1.5,
};
const LAST_LINE_FADE = "linear-gradient(to bottom, black calc(100% - 1.5lh), transparent)";

export function NodeFlowTextBody({
  text,
  disabled,
  scrollable,
  onEdit,
}: {
  text: string;
  disabled: boolean;
  scrollable: boolean;
  onEdit?: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const body = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    if (scrollable) return nodeFlowWheelGuard(body.current);
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [scrollable]);
  useEffect(() => {
    const frame = viewport.current;
    const inner = content.current;
    if (!frame || !inner || typeof ResizeObserver === "undefined") return;
    const measure = () => setCut(inner.offsetHeight > frame.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the button role and its name are set together
    // biome-ignore lint/a11y/noStaticElementInteractions: the element is a button whenever it can be edited
    <div
      ref={body}
      role={onEdit ? "button" : "group"}
      tabIndex={disabled || !onEdit ? -1 : 0}
      data-text-node-body
      className={cn(
        "h-full w-full cursor-default rounded-xl px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
        scrollable && "nowheel",
      )}
      aria-disabled={onEdit && disabled}
      aria-label={onEdit && t("p1.editText")}
      onDoubleClick={() => {
        if (!disabled) onEdit?.();
      }}
      onKeyDown={(event) => {
        if (!onEdit || disabled || isComposingKey(event.nativeEvent)) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onEdit();
        }
      }}
    >
      <div
        ref={viewport}
        className={cn(
          "[scrollbar-width:thin]",
          scrollable ? "h-full overflow-y-auto" : "h-[round(down,100%,1lh)] overflow-hidden",
        )}
        style={{ ...TEXT_NODE_TYPE, ...(cut && !scrollable && { maskImage: LAST_LINE_FADE }) }}
      >
        <div
          ref={content}
          className={cn(
            "whitespace-pre-wrap break-words",
            text ? "text-foreground/85" : "text-muted-foreground",
          )}
        >
          {text || (onEdit && t("p1.textPlaceholder"))}
        </div>
      </div>
    </div>
  );
}
