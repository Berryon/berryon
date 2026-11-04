import { Fragment, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "./ime-keyboard";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./text-node.css";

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
      className={`nf-text-body${scrollable ? " nowheel" : ""}`}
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
        <div className="nf-text-content">
          {text.split("\n\n").map((paragraph, index) => (
            // Paragraph order is the string's structure; there are no persistent block IDs.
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
          ))}
        </div>
      ) : (
        <div className="nf-text-empty">{t("p1.textPlaceholder")}</div>
      )}
    </div>
  );
}
