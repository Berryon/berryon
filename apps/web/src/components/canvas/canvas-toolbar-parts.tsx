import { CaretDownIcon, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { env } from "@/env";
import { cn } from "@/lib/utils";

export function BarButton({
  label,
  active,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cn(
        "flex h-9 items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-accent text-foreground" : "hover:bg-accent/70 hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SplitSegment({
  main,
  chevronLabel,
  open,
  onOpenChange,
  active,
  menu,
  menuClassName,
}: {
  main: ReactNode;
  chevronLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active?: boolean;
  menu: ReactNode;
  menuClassName?: string;
}) {
  return (
    <div className={cn("flex items-center rounded-full", active && "bg-accent")}>
      {main}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={chevronLabel}
            title={chevronLabel}
            className={cn(
              "-ml-1 flex h-9 w-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              open && "text-foreground",
            )}
          >
            <CaretDownIcon className="h-3 w-3" weight="bold" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="center"
          sideOffset={12}
          collisionPadding={8}
          style={{ zIndex: 270 }}
          className={cn(
            "rounded-[14px] border-border/80 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl",
            menuClassName,
          )}
        >
          {menu}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function MenuRow({
  icon: Icon,
  label,
  shortcut,
  active,
  onClick,
}: {
  icon: PhosphorIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-[8px] px-2 text-left text-[13px] transition-colors focus-visible:bg-accent/70 focus-visible:outline-hidden",
        active ? "bg-accent text-foreground" : "text-foreground/90 hover:bg-accent/70",
      )}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut ? (
        <kbd className="shrink-0 font-sans text-[11px] text-muted-foreground">{shortcut}</kbd>
      ) : null}
    </button>
  );
}

const RAIL_CENTER =
  "calc((100% + var(--agent-dock-inset, 0px) + var(--left-resource-inset, 0px) - var(--right-drawer-inset, 0px) - var(--agent-right-dock-inset, 0px)) / 2)";
const RAIL_HALF_WIDTH = "160px";
const RAIL_CLEAR_OF_ZOOM = `clamp(var(--agent-dock-inset, 0px) + var(--left-resource-inset, 0px) + ${RAIL_HALF_WIDTH}, ${RAIL_CENTER}, 100% - var(--right-drawer-inset, 0px) - var(--agent-right-dock-inset, 0px) - var(--rail-zoom) - ${RAIL_HALF_WIDTH})`;

export function CanvasToolbarNav({
  label,
  hiddenOnPhone,
  raised,
  above,
  children,
}: {
  label: string;
  hiddenOnPhone: boolean;
  raised?: boolean;
  above?: ReactNode;
  children: ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "pointer-events-none absolute bottom-3 z-200 flex -translate-x-1/2 flex-col items-center gap-2 transition-[left] duration-200 ease-out [--rail-zoom:272px] max-sm:bottom-16 max-sm:[--rail-zoom:0px]",
        raised && "bottom-16",
        hiddenOnPhone && "max-md:hidden",
      )}
      style={{
        left: env.VITE_SELF_HOST_MODE ? RAIL_CLEAR_OF_ZOOM : RAIL_CENTER,
      }}
    >
      {above}
      <div
        data-canvas-chrome
        className="pointer-events-auto flex h-11 items-center gap-1 rounded-full border border-border/80 bg-popover/90 px-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.32)] backdrop-blur-xl"
      >
        {children}
      </div>
    </nav>
  );
}

export function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border/70" />;
}
