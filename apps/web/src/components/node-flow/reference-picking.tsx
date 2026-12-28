import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./reference-picking.css";

export function NodeFlowReferencePickBanner({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation("nodeFlow");
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={nodeFlowWheelGuard}
      className="nodrag nopan nowheel fixed bottom-20 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 py-1 pr-1 pl-4 text-xs font-medium text-foreground backdrop-blur-md"
    >
      <span role="status">{t("p2.pickFromCanvas")}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5 rounded-full px-3 text-xs text-muted-foreground"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onExit();
        }}
      >
        {t("p2.exitPick")}
        <kbd className="font-sans text-[10px] opacity-70">Esc</kbd>
      </Button>
    </div>,
    document.body,
  );
}

export function NodeFlowReferencePickTarget() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[inherit] bg-background/60"
    />
  );
}

export function NodeFlowReferencePickHint({
  title,
  point,
}: {
  title: string;
  point: { x: number; y: number };
}) {
  const { t } = useTranslation("nodeFlow");
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed top-0 left-0 z-[80] flex max-w-60 items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs text-primary-foreground"
      style={{ transform: `translate(${point.x}px, ${point.y}px) translate(-50%, -100%)` }}
    >
      <span className="shrink-0">{t("p2.chooseReference")}</span>
      <span className="truncate">{title}</span>
    </div>,
    document.body,
  );
}
