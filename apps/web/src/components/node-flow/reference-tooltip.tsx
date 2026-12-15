import { type ReactElement, useState } from "react";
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
  /** Renders only the trigger, e.g. while the control's own menu is open beside it. */
  disabled?: boolean;
}

export function FlowTooltip({
  children,
  label,
  side = "top",
  sideOffset = 4,
  delayDuration,
  contentClassName,
  zIndex,
  disabled,
}: FlowTooltipProps) {
  // Controlled so `disabled` can hide the tip without remounting (and refocusing) the trigger.
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider>
      <Tooltip delayDuration={delayDuration} open={open && !disabled} onOpenChange={setOpen}>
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
