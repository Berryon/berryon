import { type ComponentProps, forwardRef, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const floatingToolbarClass =
  "pointer-events-auto fixed z-50 flex w-max max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-0.5 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 px-1.5 py-1 backdrop-blur-md overscroll-contain";

export const floatingToolbarButtonClass =
  "inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-full [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const multiSelectToolbarClass =
  "pointer-events-auto fixed z-50 flex w-max max-w-full flex-wrap items-center gap-1 whitespace-nowrap rounded-[10px] border border-border/80 bg-popover/75 px-2 py-2 backdrop-blur-md";

export const multiSelectToolbarButtonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-transparent px-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground";

export const floatingComposerClass =
  "relative overflow-visible rounded-[16px] border border-border/80 bg-popover/75 backdrop-blur-md";

export const composerSettingsTriggerClass = (open: boolean) =>
  `flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors ${
    open
      ? "bg-background/95 text-foreground"
      : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground"
  }`;

export const composerSettingsPopoverClass =
  "max-h-[var(--radix-popover-content-available-height)] w-72 overflow-y-auto rounded-[12px] border-border/80 bg-popover/95 p-0 backdrop-blur-xl";

export function ComposerSheen() {
  return (
    <div
      data-composer-sheen
      className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[16px] bg-[linear-gradient(180deg,hsl(var(--background)/0.72),transparent)]"
    />
  );
}

export function ComposerPromptWell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="px-3.5 pt-2 pb-1">
      <div
        className={cn(
          "relative rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export const FloatingToolbarButton = forwardRef<
  HTMLButtonElement,
  Omit<ComponentProps<"button">, "ref"> & { label: string; icon: ReactNode; compact?: boolean }
>(function FloatingToolbarButton({ label, icon, compact = false, className, ...props }, ref) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        floatingToolbarButtonClass,
        "disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {icon}
      {!compact && <span>{label}</span>}
    </button>
  );
  if (!compact) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
});
