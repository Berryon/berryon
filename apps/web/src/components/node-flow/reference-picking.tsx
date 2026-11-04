import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./reference-picking.css";

export function NodeFlowReferencePickBanner({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation("nodeFlow");
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={nodeFlowWheelGuard} className="nf-reference-pick-banner nodrag nopan nowheel">
      <span role="status" className="nf-reference-pick-banner-label">
        {t("p2.pickFromCanvas")}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="nf-reference-pick-banner-exit"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onExit();
        }}
      >
        {t("p2.exitPick")}
      </Button>
    </div>,
    document.body,
  );
}

export function NodeFlowReferencePickTarget() {
  const { t } = useTranslation("nodeFlow");
  return (
    <div ref={nodeFlowWheelGuard} className="nf-reference-pick-target nodrag nopan nowheel">
      <div className="nf-reference-pick-target-exit">
        <kbd>ESC</kbd>
        <span>{t("p2.exitPick")}</span>
      </div>
    </div>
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
      className="nf-reference-pick-hint"
      style={{ transform: `translate(${point.x}px, ${point.y}px) translate(-50%, -100%)` }}
    >
      <span>{t("p2.chooseReference")} </span>
      <span className="nf-reference-pick-hint-title">{title}</span>
    </div>,
    document.body,
  );
}
