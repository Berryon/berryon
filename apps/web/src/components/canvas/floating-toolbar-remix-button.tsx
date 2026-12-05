import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CanvasRemixStatus } from "./use-canvas-remix-session";

interface FloatingToolbarRemixButtonProps {
  status: CanvasRemixStatus;
  onActivate: () => void;
  compact: boolean;
}

export function FloatingToolbarRemixButton({
  status,
  onActivate,
  compact,
}: FloatingToolbarRemixButtonProps) {
  const { t } = useTranslation("canvas");
  if (status === "idle" || status === "ineligible") return null;

  const isChecking = status === "checking";
  const isActive = status === "active";

  const label = t("floatingToolbar.remix");
  const button = (
    <button
      type="button"
      data-canvas-remix-trigger
      onClick={onActivate}
      aria-busy={isChecking}
      disabled={isChecking}
      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors ${
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-transparent text-foreground hover:bg-accent/80 disabled:cursor-wait disabled:text-muted-foreground"
      }`}
      aria-label={label}
      aria-pressed={isActive}
    >
      {isChecking ? <BerryOrbit /> : <ArrowsClockwiseIcon className="h-4 w-4" />}
      {!compact && <span>{label}</span>}
    </button>
  );

  return compact ? (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  ) : (
    button
  );
}
