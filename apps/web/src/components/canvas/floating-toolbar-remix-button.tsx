import { ArrowsClockwiseIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { CanvasRemixStatus } from "./use-canvas-remix-session";

interface FloatingToolbarRemixButtonProps {
  status: CanvasRemixStatus;
  onActivate: () => void;
}

export function FloatingToolbarRemixButton({
  status,
  onActivate,
}: FloatingToolbarRemixButtonProps) {
  const { t } = useTranslation("canvas");
  if (status === "idle" || status === "ineligible") return null;

  const isChecking = status === "checking";
  const isActive = status === "active";

  return (
    <button
      type="button"
      data-canvas-remix-trigger
      onClick={onActivate}
      disabled={isChecking}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors ${
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-transparent text-foreground hover:bg-accent/80 disabled:cursor-wait disabled:text-muted-foreground"
      }`}
      title={t("floatingToolbar.remix")}
      aria-pressed={isActive}
    >
      {isChecking ? (
        <SpinnerGapIcon className="h-4 w-4 animate-spin" />
      ) : (
        <ArrowsClockwiseIcon className="h-4 w-4" />
      )}
      <span>{t("floatingToolbar.remix")}</span>
    </button>
  );
}
