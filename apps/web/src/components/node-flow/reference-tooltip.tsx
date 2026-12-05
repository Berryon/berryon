import type { ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "./tooltip.css";

export interface FlowTooltipProps {
  children: ReactElement;
  label: string;
  side?: "top" | "right" | "bottom" | "left";
  sideOffset?: number;
  delayDuration?: number;
  contentClassName?: string;
  zIndex?: number;
}

export function FlowTooltip({
  children,
  label,
  side = "top",
  sideOffset = 4,
  delayDuration,
  contentClassName,
  zIndex,
}: FlowTooltipProps) {
  return (
    <TooltipProvider>
      <Tooltip delayDuration={delayDuration}>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent
          className={cn("nf-reference-tooltip", contentClassName)}
          side={side}
          sideOffset={sideOffset}
          style={{ zIndex }}
        >
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
