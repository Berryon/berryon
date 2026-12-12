import { SparkleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Nb3EditableLayersPillProps {
  active: boolean;
  onToggle: () => void;
}

/**
 * First-class composer toggle for Nano Banana 3 multi-layer editable SVG artwork.
 */
export function Nb3EditableLayersPill({ active, onToggle }: Nb3EditableLayersPillProps) {
  const { t } = useTranslation("canvas");
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="nb3-editable-layers-pill"
            aria-pressed={active}
            onClick={onToggle}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors ${
              active
                ? "bg-primary/15 text-foreground ring-1 ring-primary/45 ring-inset hover:bg-primary/20"
                : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground"
            }`}
          >
            <SparkleIcon
              className={`h-3.5 w-3.5 shrink-0 ${active ? "text-primary" : ""}`}
              weight={active ? "fill" : "regular"}
            />
            <span>{t("settings.editableLayersPill")}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          sideOffset={10}
          data-testid="nb3-editable-layers-tooltip"
          className="z-[300] max-w-72 whitespace-normal text-xs leading-relaxed"
        >
          {t("settings.editableLayersTooltip")}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
