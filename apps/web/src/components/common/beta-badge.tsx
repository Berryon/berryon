import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface BetaBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  label: string;
}

export function BetaBadge({ label, className, ...props }: BetaBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border border-border/70 bg-background/55 px-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.12em]",
        className,
      )}
      {...props}
    >
      {label}
    </span>
  );
}
