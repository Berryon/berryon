import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function TopBarToggle({
  label,
  icon: Icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon: Icon;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50",
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="max-lg:hidden">{label}</span>
    </button>
  );
}

export function TopBarPill({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md">
      {children}
    </div>
  );
}

export function TopBarStart({
  hiddenOnPhone,
  children,
}: {
  hiddenOnPhone: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-canvas-top-bar
      className={cn(
        "pointer-events-none fixed top-3 z-300 flex min-w-0 max-w-[60vw] items-center gap-2 transition-[left] duration-200 ease-out sm:top-6",
        "left-[calc(var(--agent-dock-inset,0px)+var(--left-resource-inset,0px)+12px)]",
        hiddenOnPhone && "max-md:hidden",
      )}
    >
      {children}
    </div>
  );
}

export function TopBarEnd({
  hiddenOnPhone,
  children,
}: {
  hiddenOnPhone: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-canvas-top-bar-actions
      className={cn(
        "pointer-events-none fixed top-3 z-300 flex items-center transition-[right] duration-200 ease-out sm:top-6",
        "right-[calc(var(--right-drawer-inset,0px)+var(--agent-right-dock-inset,0px)+12px)]",
        "sm:right-[calc(var(--right-drawer-inset,0px)+var(--agent-right-dock-inset,0px)+24px)]",
        hiddenOnPhone && "max-md:hidden",
      )}
    >
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}
