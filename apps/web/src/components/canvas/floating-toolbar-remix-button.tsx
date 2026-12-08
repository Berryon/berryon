import { MagicWandIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface FloatingToolbarRemixButtonProps {
  /** True while Quick edit (image mode) is open for the selection. */
  active: boolean;
  onActivate: () => void;
  compact: boolean;
}

/**
 * Universal Quick edit entry. It works on every settled image — generated,
 * uploaded, upscaled or decomposed — because the selected image itself is
 * attached as the reference; a task recipe only adds prompt/param hydration.
 */
export function FloatingToolbarRemixButton({
  active,
  onActivate,
  compact,
}: FloatingToolbarRemixButtonProps) {
  const { t } = useTranslation("canvas");
  const label = t("imageTools.quickEdit");
  const button = (
    <button
      type="button"
      data-canvas-remix-trigger
      onClick={onActivate}
      className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 ${
        active
          ? "bg-primary text-primary-foreground"
          : "bg-transparent text-foreground hover:bg-accent/80"
      }`}
      aria-label={label}
      aria-pressed={active}
    >
      <MagicWandIcon className="h-4 w-4" />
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
