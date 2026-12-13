import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as React from "react";
import { guardCompositionEscape } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { OverlayLayer, useOverlayLayer } from "./overlay-layer";

const Popover = PopoverPrimitive.Root;

const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverAnchor = PopoverPrimitive.Anchor;

/** Control a popover from a menu item while positioning it at the persistent menu button. */
export interface MenuPopoverControl {
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Where popovers portal to when `container` is not passed. Defaults to <body>; embedded app
 * previews (the homepage demo) point it at their own frame so popovers scale and clip with it.
 */
const PopoverPortalContainerContext = React.createContext<HTMLElement | null>(null);

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
    container?: React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Portal>["container"];
  }
>(({ className, align = "center", sideOffset = 4, container, style, ...props }, ref) => {
  const defaultContainer = React.useContext(PopoverPortalContainerContext);
  const overlay = useOverlayLayer(style);
  return (
    <OverlayLayer.Provider value={overlay.layer}>
      <PopoverPrimitive.Portal container={container ?? defaultContainer}>
        <PopoverPrimitive.Content
          style={overlay.style}
          ref={ref}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
            className,
          )}
          {...props}
          onEscapeKeyDown={guardCompositionEscape(props.onEscapeKeyDown)}
        />
      </PopoverPrimitive.Portal>
    </OverlayLayer.Provider>
  );
});
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverAnchor, PopoverContent, PopoverPortalContainerContext, PopoverTrigger };
