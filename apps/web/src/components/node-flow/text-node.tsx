import { Fragment, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { isComposingKey } from "./ime-keyboard";
import { nodeFlowWheelGuard } from "./wheel-guard";

export const textNodeTypeClass =
  "px-4 py-3 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere] [&_p]:my-0 [&_p]:whitespace-pre-wrap [&_p+p]:mt-3";

export function NodeFlowTextBody({
  text,
  disabled,
  scrollable,
  onEdit,
}: {
  text: string;
  disabled: boolean;
  scrollable: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scrollable) return nodeFlowWheelGuard(body.current);
  }, [scrollable]);
  return (
    // biome-ignore lint/a11y/useSemanticElements: block paragraphs cannot be valid button children
    <div
      ref={body}
      role="button"
      tabIndex={disabled ? -1 : 0}
      data-text-node-body
      className={cn(
        "h-full w-full cursor-default overflow-y-auto rounded-[inherit] text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        textNodeTypeClass,
        scrollable && "nowheel",
      )}
      aria-disabled={disabled}
      aria-label={t("p1.editText")}
      onDoubleClick={() => {
        if (!disabled) onEdit();
      }}
      onKeyDown={(event) => {
        if (disabled || isComposingKey(event.nativeEvent)) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onEdit();
        }
      }}
    >
      {text ? (
        text.split("\n\n").map((paragraph, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: immutable text rendering
          <p key={index}>
            {paragraph ? (
              paragraph.split("\n").map((line, lineIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: immutable text rendering
                <Fragment key={lineIndex}>
                  {lineIndex > 0 && <br />}
                  {line}
                </Fragment>
              ))
            ) : (
              <br />
            )}
          </p>
        ))
      ) : (
        <p className="text-muted-foreground">{t("p1.textPlaceholder")}</p>
      )}
    </div>
  );
}
