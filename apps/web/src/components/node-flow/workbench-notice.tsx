import type { ReactNode } from "react";

export function NodeFlowNotice({
  children,
  action,
  onAction,
}: {
  children: ReactNode;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-4 top-20 z-40 flex justify-center">
      <div
        role="alert"
        className="pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl border border-border/80 bg-popover/90 py-1.5 pr-1.5 pl-4 text-[13px] shadow-lg backdrop-blur-xl"
      >
        <span className="min-w-0 text-destructive">{children}</span>
        <button
          type="button"
          onClick={onAction}
          className="h-7 shrink-0 rounded-full px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {action}
        </button>
      </div>
    </div>
  );
}
