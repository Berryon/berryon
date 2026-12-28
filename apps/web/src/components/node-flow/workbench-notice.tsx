import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function NodeFlowNotice({
  role,
  children,
  action,
  disabled,
  onAction,
}: {
  role: "alert" | "status";
  children: ReactNode;
  action: string;
  disabled?: boolean;
  onAction: () => void;
}) {
  return (
    <div
      role={role}
      className="pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl border border-border/80 bg-popover/90 py-1.5 pr-1.5 pl-4 text-[13px] shadow-lg backdrop-blur-xl"
    >
      <span className={cn("min-w-0", role === "alert" ? "text-destructive" : "text-foreground")}>
        {children}
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={onAction}
        className="h-7 shrink-0 rounded-full px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        {action}
      </button>
    </div>
  );
}
