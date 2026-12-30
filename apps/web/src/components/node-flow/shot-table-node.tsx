import type { NodeFlowDocument } from "@repo/shared";
import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { readShotTable } from "@/lib/node-flow-shots";
import { cn } from "@/lib/utils";
import { isComposingKey } from "./ime-keyboard";
import { ShotThumbnail } from "./shot-table-media";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function ShotTableNodeBody({
  document,
  nodeId,
  disabled,
  scrollable,
  onOpen,
}: {
  document: NodeFlowDocument;
  nodeId: string;
  disabled: boolean;
  scrollable: boolean;
  onOpen?: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const body = useRef<HTMLDivElement>(null);
  const view = readShotTable(document, nodeId);
  useLayoutEffect(() => {
    if (scrollable) return nodeFlowWheelGuard(body.current);
    if (body.current) body.current.scrollTop = 0;
  }, [scrollable]);
  if (!view) return null;
  const portrait = view.table.aspectRatio === "9:16";
  return (
    // biome-ignore lint/a11y/useSemanticElements: rows of text and media cannot sit inside a native button
    <div
      ref={body}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={t("shots.open")}
      aria-disabled={disabled}
      data-shot-table-node
      className={cn(
        "h-full w-full cursor-default rounded-xl px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
        scrollable
          ? "nowheel overflow-y-auto overscroll-contain [scrollbar-width:thin]"
          : "overflow-hidden",
      )}
      onDoubleClick={() => {
        if (!disabled) onOpen?.();
      }}
      onKeyDown={(event) => {
        if (disabled || isComposingKey(event.nativeEvent)) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        onOpen?.();
      }}
    >
      {view.shots.map((shot, index) => (
        <div
          key={shot.id}
          className="flex items-center gap-3 border-b border-border/60 px-2 py-2 last:border-b-0"
        >
          <span className="w-5 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {index + 1}
          </span>
          <ShotThumbnail
            image={shot.image}
            video={shot.video}
            className={portrait ? "h-14 w-8" : "h-10 w-16"}
          />
          <span className="min-w-0 flex-1 text-[13px] leading-5">
            <span className="line-clamp-2 text-foreground/85">{shot.scene}</span>
            {shot.line && (
              <span className="line-clamp-1 text-muted-foreground">{`“${shot.line}”`}</span>
            )}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {t("shots.seconds", { seconds: shot.seconds })}
          </span>
        </div>
      ))}
    </div>
  );
}
